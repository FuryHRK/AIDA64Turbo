// OrbitSensors - lecteur de capteurs pour Orbit Dashboard.
// Ordre des sources :
//   1. HWiNFO64 (memoire partagee "HWiNFO_SENS_SM2") si HWiNFO tourne et l'expose ;
//   2. sinon LibreHardwareMonitorLib (MPL-2.0), ouverte seulement quand necessaire.
// Les images par seconde viennent de RivaTuner Statistics Server s'il tourne.
// Ecrit une ligne JSON par intervalle sur stdout.
// Options : --no-hwinfo (LHM seul), --hwinfo-only (pas de repli LHM).
//
// Volontairement en C# 5 : compilable avec le csc.exe fourni avec Windows
// (%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe) ou avec mono (mcs).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;

namespace Orbit
{
    public static class Program
    {
        static string baseDir;

        [STAThread]
        public static int Main(string[] args)
        {
            baseDir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
            // Charge les DLL a cote de l'exe quelle que soit la version demandee
            // (evite les problemes de "binding redirect").
            AppDomain.CurrentDomain.AssemblyResolve += delegate (object s, ResolveEventArgs e)
            {
                string name = new AssemblyName(e.Name).Name;
                string p = Path.Combine(baseDir, name + ".dll");
                return File.Exists(p) ? Assembly.LoadFrom(p) : null;
            };

            int interval = 1000, parent = 0;
            bool once = false, useHwinfo = true, useLhm = true;
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--interval" && i + 1 < args.Length) int.TryParse(args[++i], out interval);
                else if (args[i] == "--parent" && i + 1 < args.Length) int.TryParse(args[++i], out parent);
                else if (args[i] == "--once") once = true;
                else if (args[i] == "--no-hwinfo") useHwinfo = false;
                else if (args[i] == "--hwinfo-only") useLhm = false;
                else if (args[i] == "--hwinfo-file" && i + 1 < args.Length) HwinfoReader.DebugFile = args[++i];
            }
            if (interval < 250) interval = 250;

            try { return Run(interval, parent, once, useHwinfo, useLhm); }
            catch (Exception ex)
            {
                Console.Error.WriteLine("FATAL " + ex);
                return 1;
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        static int Run(int interval, int parent, bool once, bool useHwinfo, bool useLhm)
        {
            Console.OutputEncoding = new UTF8Encoding(false);
            HardwareReader hw = null;          // ouvert a la demande (HWiNFO absent ou expire)
            string hwError = null;
            var hwinfo = new HwinfoReader();
            var rtss = new RtssReader();
            var sb = new StringBuilder(32768);
            bool admin = IsAdmin();
            bool pawn = PawnIoInstalled();

            while (true)
            {
                if (parent > 0 && !ParentAlive(parent)) return 0;

                sb.Length = 0;
                sb.Append("{\"admin\":").Append(admin ? "true" : "false");
                sb.Append(",\"pawnio\":").Append(pawn ? "true" : "false");

                string hwState = useHwinfo ? hwinfo.Probe() : "off"; // ok | absent | stale | off
                sb.Append(",\"hwinfo\":\"").Append(hwState).Append('"');

                double fps;
                string fpsApp;
                if (rtss.TryRead(out fps, out fpsApp))
                {
                    sb.Append(",\"fps\":").Append(fps.ToString("0.0", CultureInfo.InvariantCulture));
                    sb.Append(",\"fpsApp\":"); Json(sb, fpsApp);
                }

                if (hwState == "ok")
                {
                    sb.Append(",\"src\":\"hwinfo\",\"readings\":[");
                    hwinfo.Append(sb);
                    sb.Append(']');
                }
                else if (useLhm)
                {
                    if (hw == null && hwError == null)
                    {
                        try { hw = OpenLhm(); }
                        catch (Exception ex) { hwError = ex.GetType().Name + ": " + ex.Message; Console.Error.WriteLine("WARN lhm " + ex); }
                    }
                    if (hw != null && hw.Warning != null) { sb.Append(",\"warning\":"); Json(sb, hw.Warning); }
                    if (hwError != null) { sb.Append(",\"warning\":"); Json(sb, hwError); }
                    sb.Append(",\"src\":\"lhm\",\"sensors\":[");
                    if (hw != null) hw.Append(sb);
                    sb.Append(']');
                }
                else
                {
                    sb.Append(",\"src\":\"none\"");
                }
                sb.Append('}');
                Console.Out.WriteLine(sb.ToString());
                Console.Out.Flush();

                if (once) return 0;
                Thread.Sleep(interval);
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        static HardwareReader OpenLhm() { return new HardwareReader(); }

        public static void Json(StringBuilder sb, string s)
        {
            sb.Append('"');
            if (s != null)
            {
                foreach (char c in s)
                {
                    if (c == '"' || c == '\\') sb.Append('\\').Append(c);
                    else if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4"));
                    else sb.Append(c);
                }
            }
            sb.Append('"');
        }

        static bool IsAdmin()
        {
            try { return new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator); }
            catch { return false; }
        }

        static bool PawnIoInstalled()
        {
            try
            {
                using (var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO"))
                    return k != null;
            }
            catch { return false; }
        }

        static bool ParentAlive(int pid)
        {
            try { var p = Process.GetProcessById(pid); return !p.HasExited; }
            catch { return false; }
        }
    }

    // ------------------------------------------------------------------------
    class HardwareReader
    {
        LibreHardwareMonitor.Hardware.Computer computer;
        public string Warning;

        public HardwareReader()
        {
            // Ouverture en cascade : si un groupe echoue (pilote PawnIO absent, pas
            // de droits admin...), on retente sans lui pour garder le reste.
            bool[][] tries = {
                new[] { true, true, true },   // cpu, reseau, gpu+ram
                new[] { false, true, true },
                new[] { true, false, true },
                new[] { false, false, true },
            };
            string[] names = { "", "cpu", "reseau", "cpu+reseau" };
            Exception last = null;
            for (int i = 0; i < tries.Length; i++)
            {
                try
                {
                    computer = Open(tries[i][0], tries[i][1]);
                    if (i > 0) Warning = "groupe(s) desactive(s) : " + names[i] + " (" + last.GetType().Name + ": " + last.Message + ")";
                    return;
                }
                catch (Exception ex)
                {
                    last = ex;
                    Console.Error.WriteLine("WARN open " + names[i] + " " + ex.Message);
                }
            }
            throw last;
        }

        static LibreHardwareMonitor.Hardware.Computer Open(bool cpu, bool net)
        {
            var computer = new LibreHardwareMonitor.Hardware.Computer();
            computer.IsCpuEnabled = cpu;
            computer.IsGpuEnabled = true;
            computer.IsMemoryEnabled = true;
            computer.IsNetworkEnabled = net;
            computer.IsMotherboardEnabled = false;
            computer.IsControllerEnabled = false;
            computer.IsStorageEnabled = false;
            computer.IsPsuEnabled = false;
            computer.IsBatteryEnabled = false;
            computer.Open();
            return computer;
        }

        public void Append(StringBuilder sb)
        {
            bool first = true;
            foreach (var h in computer.Hardware) Visit(h, sb, ref first);
        }

        void Visit(LibreHardwareMonitor.Hardware.IHardware h, StringBuilder sb, ref bool first)
        {
            try { h.Update(); } catch { }
            foreach (var s in h.Sensors)
            {
                if (!first) sb.Append(',');
                first = false;
                sb.Append("{\"id\":"); Program.Json(sb, s.Identifier.ToString());
                sb.Append(",\"hw\":"); Program.Json(sb, h.Name);
                sb.Append(",\"hwType\":\"").Append(h.HardwareType.ToString()).Append('"');
                sb.Append(",\"type\":\"").Append(s.SensorType.ToString()).Append('"');
                sb.Append(",\"name\":"); Program.Json(sb, s.Name);
                sb.Append(",\"value\":");
                float? v = s.Value;
                if (v.HasValue && !float.IsNaN(v.Value) && !float.IsInfinity(v.Value))
                    sb.Append(v.Value.ToString("0.###", CultureInfo.InvariantCulture));
                else sb.Append("null");
                sb.Append('}');
            }
            foreach (var sub in h.SubHardware) Visit(sub, sb, ref first);
        }
    }

    // ------------------------------------------------------------------------
    // HWiNFO64 : memoire partagee "HWiNFO_SENS_SM2" (Settings > Shared Memory Support).
    // Disposition (structures packees, documentees par HWiNFO) :
    //   en-tete : signature 'HWiS', version, revision, poll_time (int64, secondes Unix),
    //             offset/taille/nombre des capteurs, offset/taille/nombre des lectures
    //   capteur : id, instance, nom d'origine[128], nom utilisateur[128]
    //   lecture : type, index capteur, id, libelle d'origine[128], libelle utilisateur[128],
    //             unite[16], valeur, min, max, moyenne (double)
    // La version gratuite coupe la memoire partagee au bout de 12 h : poll_time ne
    // bouge plus (ou la signature devient 'DEAD'), on repasse alors sur LHM.
    class HwinfoReader
    {
        const uint SIG_OK = 0x53695748;   // 'HWiS'
        static readonly string[] Names = { @"Global\HWiNFO_SENS_SM2", "HWiNFO_SENS_SM2" };
        static readonly string[] Types = { "none", "temp", "volt", "fan", "current", "power", "clock", "usage", "other" };
        static readonly DateTime Epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);

        byte[] data;
        public static string DebugFile;   // --hwinfo-file : lit un instantane sur disque (tests)
        long lastPoll = -1;
        DateTime lastChange = DateTime.MinValue;
        bool everSeen;

        /// <summary>Lit la memoire partagee. Renvoie ok, absent ou stale.</summary>
        public string Probe()
        {
            data = null;
            if (DebugFile != null) { data = File.ReadAllBytes(DebugFile); lastChange = DateTime.UtcNow; return "ok"; }
            foreach (string n in Names)
            {
                try
                {
                    using (var mmf = MemoryMappedFile.OpenExisting(n, MemoryMappedFileRights.Read))
                    using (var v = mmf.CreateViewAccessor(0, 0, MemoryMappedFileAccess.Read))
                    {
                        int len = (int)Math.Min(v.Capacity, 16 * 1024 * 1024);
                        var b = new byte[len];
                        v.ReadArray(0, b, 0, len);
                        data = b;
                        break;
                    }
                }
                catch { }
            }
            if (data == null || data.Length < 44) return everSeen ? "stale" : "absent";
            everSeen = true;
            if (BitConverter.ToUInt32(data, 0) != SIG_OK) return "stale";

            long poll = BitConverter.ToInt64(data, 12);
            if (poll != lastPoll) { lastPoll = poll; lastChange = DateTime.UtcNow; }
            // poll_time est en secondes : on tolere quelques intervalles de rafraichissement.
            double ageByClock = (DateTime.UtcNow - Epoch.AddSeconds(poll)).TotalSeconds;
            double sinceChange = (DateTime.UtcNow - lastChange).TotalSeconds;
            if (ageByClock > 10 && sinceChange > 10) return "stale";
            return "ok";
        }

        public void Append(StringBuilder sb)
        {
            uint sOff = BitConverter.ToUInt32(data, 20), sSize = BitConverter.ToUInt32(data, 24), sNum = BitConverter.ToUInt32(data, 28);
            uint rOff = BitConverter.ToUInt32(data, 32), rSize = BitConverter.ToUInt32(data, 36), rNum = BitConverter.ToUInt32(data, 40);
            if (sNum > 4096 || rNum > 65536) return;

            var sensors = new string[sNum];
            for (uint i = 0; i < sNum; i++)
            {
                long o = sOff + (long)i * sSize;
                if (o + 264 > data.Length) break;
                sensors[i] = Str(o + 8, 128);   // nom d'origine (anglais, independant de la langue)
            }

            bool first = true;
            for (uint i = 0; i < rNum; i++)
            {
                long o = rOff + (long)i * rSize;
                if (o + 316 > data.Length) break;
                uint type = BitConverter.ToUInt32(data, (int)o);
                uint si = BitConverter.ToUInt32(data, (int)o + 4);
                uint id = BitConverter.ToUInt32(data, (int)o + 8);
                string label = Str(o + 12, 128);
                string unit = Str(o + 268, 16);
                double val = BitConverter.ToDouble(data, (int)o + 284);

                if (!first) sb.Append(',');
                first = false;
                sb.Append("{\"sensor\":"); Program.Json(sb, si < sNum ? sensors[si] : "");
                sb.Append(",\"si\":").Append(si);
                sb.Append(",\"id\":").Append(id);
                sb.Append(",\"type\":\"").Append(type < Types.Length ? Types[type] : "other").Append('"');
                sb.Append(",\"label\":"); Program.Json(sb, label);
                sb.Append(",\"unit\":"); Program.Json(sb, unit);
                sb.Append(",\"value\":");
                if (double.IsNaN(val) || double.IsInfinity(val)) sb.Append("null");
                else sb.Append(val.ToString("0.###", CultureInfo.InvariantCulture));
                sb.Append('}');
            }
        }

        string Str(long o, int max)
        {
            int n = 0;
            while (n < max && o + n < data.Length && data[o + n] != 0) n++;
            return Encoding.Default.GetString(data, (int)o, n).Trim();
        }
    }

    // ------------------------------------------------------------------------
    // RivaTuner Statistics Server : memoire partagee "RTSSSharedMemoryV2".
    // Disposition documentee dans RTSSSharedMemory.h (SDK RTSS).
    class RtssReader
    {
        const uint SIGNATURE = 0x52545353; // 'RTSS'

        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

        public bool TryRead(out double fps, out string app)
        {
            fps = 0; app = null;
            try
            {
                using (var mmf = MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2", MemoryMappedFileRights.Read))
                using (var v = mmf.CreateViewAccessor(0, 0, MemoryMappedFileAccess.Read))
                {
                    if (v.ReadUInt32(0) != SIGNATURE) return false;
                    uint entrySize = v.ReadUInt32(8);
                    uint arrOffset = v.ReadUInt32(12);
                    uint arrSize = v.ReadUInt32(16);
                    if (entrySize < 284 || arrSize == 0 || arrSize > 256) return false;

                    uint fg = 0;
                    try { GetWindowThreadProcessId(GetForegroundWindow(), out fg); } catch { }

                    double best = 0, fgFps = -1;
                    string bestApp = null, fgApp = null;
                    for (uint i = 0; i < arrSize; i++)
                    {
                        long o = arrOffset + (long)i * entrySize;
                        if (o + 284 > v.Capacity) break;
                        uint pid = v.ReadUInt32(o);
                        if (pid == 0) continue;
                        uint t0 = v.ReadUInt32(o + 268);
                        uint t1 = v.ReadUInt32(o + 272);
                        uint frames = v.ReadUInt32(o + 276);
                        if (t1 <= t0 || frames == 0) continue;
                        // Entree figee depuis plus de 3 s : application fermee ou en pause.
                        uint now = (uint)Environment.TickCount;
                        if (now - t1 > 3000) continue;
                        double f = 1000.0 * frames / (t1 - t0);
                        string name = ReadName(v, o + 4);
                        if (pid == fg) { fgFps = f; fgApp = name; }
                        if (f > best) { best = f; bestApp = name; }
                    }
                    if (fgFps >= 0) { fps = fgFps; app = fgApp; return true; }
                    if (best > 0) { fps = best; app = bestApp; return true; }
                }
            }
            catch { }
            return false;
        }

        static string ReadName(MemoryMappedViewAccessor v, long o)
        {
            var b = new byte[260];
            v.ReadArray(o, b, 0, 260);
            int n = Array.IndexOf(b, (byte)0);
            if (n < 0) n = 260;
            string full = Encoding.Default.GetString(b, 0, n);
            try { return Path.GetFileNameWithoutExtension(full); } catch { return full; }
        }
    }
}
