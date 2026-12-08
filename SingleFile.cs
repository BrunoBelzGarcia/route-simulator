using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;

static class Launch
{
    [STAThread]
    static void Main()
    {
        try
        {
            var assembly = Assembly.GetExecutingAssembly();
            using (var payload = assembly.GetManifestResourceStream("app.zip"))
            using (var sha = SHA256.Create())
            {
                var version = BitConverter.ToString(sha.ComputeHash(payload)).Replace("-", "").Substring(0, 16);
                var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Route Simulator");
                var install = Path.Combine(root, "Apps", version);
                var exe = Path.Combine(install, "Route Simulator", "Route Simulator.exe");
                if (!File.Exists(exe))
                {
                    Directory.CreateDirectory(install);
                    payload.Position = 0;
                    using (var archive = new ZipArchive(payload, ZipArchiveMode.Read))
                        foreach (var entry in archive.Entries)
                        {
                            var path = Path.GetFullPath(Path.Combine(install, entry.FullName));
                            if (!path.StartsWith(install + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw new IOException("Invalid app package path.");
                            if (entry.Name.Length == 0) { Directory.CreateDirectory(path); continue; }
                            Directory.CreateDirectory(Path.GetDirectoryName(path));
                            entry.ExtractToFile(path, true);
                        }
                }
                var start = new ProcessStartInfo(exe) { WorkingDirectory = Path.GetDirectoryName(exe), UseShellExecute = false };
                var python = Path.Combine(root, "python-path.txt");
                if (File.Exists(python)) start.EnvironmentVariables["ROUTE_SIMULATOR_PYTHON"] = File.ReadAllText(python).Trim();
                Process.Start(start);
            }
        }
        catch (Exception error) { MessageBox.Show(error.Message, "Route Simulator"); }
    }
}
