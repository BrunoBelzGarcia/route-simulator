using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        ServicePointManager.SecurityProtocol = SecurityProtocolType.SystemDefault;
        Application.Run(new RouteWindow());
    }
}

internal sealed class RouteWindow : Form
{
    private const string AppOrigin = "https://route-simulator.local/";
    private readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
    private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 20000000 };
    private readonly HttpClient routeServices = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(20)
    };
    private Process phoneBridge;
    private readonly Timer phoneClock = new Timer { Interval = 250 };

    internal RouteWindow()
    {
        Text = "Route Simulator";
        AutoScaleMode = AutoScaleMode.Dpi;
        Size = new Size(1290, 865);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(247, 249, 247);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Controls.Add(view);
        phoneClock.Tick += (s, e) =>
        {
            if (phoneBridge == null || phoneBridge.HasExited) { phoneClock.Stop(); return; }
            view.CoreWebView2.PostWebMessageAsJson("{\"kind\":\"iphone-clock\"}");
        };
        Shown += Initialize;
    }

    protected override void OnLoad(EventArgs e)
    {
        Rectangle desktop = Screen.FromHandle(Handle).WorkingArea;
        int width = Math.Min(desktop.Width, 1290 * DeviceDpi / 96);
        int height = Math.Min(desktop.Height, 865 * DeviceDpi / 96);
        MinimumSize = new Size(Math.Min(desktop.Width, 810 * DeviceDpi / 96), Math.Min(desktop.Height, 670 * DeviceDpi / 96));
        SetBounds(desktop.Left + (desktop.Width - width) / 2, desktop.Top + (desktop.Height - height) / 2, width, height);
        base.OnLoad(e);
    }

    private async void Initialize(object sender, EventArgs args)
    {
        try
        {
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Route Simulator", "WebView2");
            string assets = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets");
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(environment);
            var browser = view.CoreWebView2;
            browser.Settings.IsStatusBarEnabled = false;
            browser.Settings.AreDevToolsEnabled = false;
            browser.Settings.AreDefaultContextMenusEnabled = false;
            browser.Settings.UserAgent += " RouteSimulator/1.0";
            browser.SetVirtualHostNameToFolderMapping("route-simulator.local", assets, CoreWebView2HostResourceAccessKind.DenyCors);
            browser.NavigationStarting += (s, e) =>
            {
                if (!e.Uri.StartsWith(AppOrigin, StringComparison.Ordinal)) e.Cancel = true;
            };
            browser.NewWindowRequested += OpenHelpLink;
            browser.WebMessageReceived += OnMessage;
            browser.Navigate(AppOrigin + "index.html");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show(this, "Install the Microsoft Edge WebView2 Evergreen Runtime and then reopen Route Simulator. The setup guide includes the download link.", Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
            Close();
        }
        catch (Exception error)
        {
            MessageBox.Show(this, error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private static void OpenHelpLink(object sender, CoreWebView2NewWindowRequestedEventArgs args)
    {
        args.Handled = true;
        Uri target;
        if (!Uri.TryCreate(args.Uri, UriKind.Absolute, out target) || target.Scheme != "https") return;
        if (target.Host != "www.openstreetmap.org" && target.Host != "myprojects.geoapify.com" && target.Host != "routing.openstreetmap.de") return;
        try { Process.Start(new ProcessStartInfo(target.AbsoluteUri) { UseShellExecute = true }); }
        catch (System.ComponentModel.Win32Exception) { }
    }

    private void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != AppOrigin + "index.html") return;
        var request = json.Deserialize<AppRequest>(args.WebMessageAsJson);
        if (request == null) return;
        if (request.kind == "export") BeginInvoke(new Action(() => SaveRoute(request)));
        if (request.kind == "geoapify" || request.kind == "osrm") RequestProvider(request);
        if (request.kind == "iphone") SendPhoneCommand(request);
    }

    private async void RequestProvider(AppRequest request)
    {
        if (String.IsNullOrWhiteSpace(request.query)) return;
        string endpoint;
        if (request.kind == "osrm")
        {
            if (!Regex.IsMatch(request.path ?? "", @"\A[-0-9.,;]{1,800}\z")) return;
            endpoint = "https://routing.openstreetmap.de/routed-car/route/v1/driving/" + request.path;
        }
        else
        {
            if (request.path != "geocode/search") return;
            endpoint = "https://api.geoapify.com/v1/" + request.path;
        }
        try
        {
            var url = new UriBuilder(endpoint) { Query = request.query };
            using (var query = new HttpRequestMessage(HttpMethod.Get, url.Uri))
            {
                query.Headers.UserAgent.ParseAdd("RouteSimulator/1.1");
                using (var response = await routeServices.SendAsync(query))
                {
                    var body = response.IsSuccessStatusCode || request.kind == "osrm" && response.StatusCode == HttpStatusCode.BadRequest
                        ? await response.Content.ReadAsStringAsync() : null;
                    if (!IsDisposed) view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new
                    {
                        kind = "provider-result", request.id, status = (int)response.StatusCode, body
                    }));
                }
            }
        }
        catch (Exception)
        {
            if (!IsDisposed) view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new
            {
                kind = "provider-result", request.id, status = 0
            }));
        }
    }

    private void SendPhoneCommand(AppRequest request)
    {
        if (request.action != "connect" && request.action != "set" && request.action != "restore") return;
        try
        {
            if (phoneBridge == null || phoneBridge.HasExited)
            {
                if (request.action != "connect") throw new InvalidOperationException("Connect the iPhone first.");
                if (phoneBridge != null) phoneBridge.Dispose();
                var folder = AppDomain.CurrentDomain.BaseDirectory;
                var python = Environment.GetEnvironmentVariable("ROUTE_SIMULATOR_PYTHON");
                if (String.IsNullOrWhiteSpace(python)) python = Path.Combine(folder, ".iphone-venv", "Scripts", "python.exe");
                if (!File.Exists(python)) throw new InvalidOperationException("Run Setup-iPhone.ps1 from the Route Simulator folder first.");
                var child = new Process { EnableRaisingEvents = true };
                child.StartInfo = new ProcessStartInfo
                {
                    FileName = python,
                    Arguments = "-u \"" + Path.Combine(folder, "iphone_bridge.py") + "\"",
                    WorkingDirectory = folder,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardInput = true,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true
                };
                child.OutputDataReceived += (s, e) =>
                {
                    if (!String.IsNullOrEmpty(e.Data)) PostPhoneEvent(child, e.Data);
                };
                child.Exited += (s, e) => PostPhoneEvent(child, "{\"event\":\"bridge-exited\"}");
                if (!child.Start()) throw new InvalidOperationException("The iPhone bridge could not start.");
                phoneBridge = child;
                phoneClock.Start();
                child.BeginOutputReadLine();
                child.BeginErrorReadLine();
            }
            phoneBridge.StandardInput.WriteLine(json.Serialize(new { request.id, request.action, request.lat, request.lon }));
            phoneBridge.StandardInput.Flush();
        }
        catch (Exception error)
        {
            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new
            {
                kind = "iphone-result",
                reply = new { request.id, ok = false, message = error.Message }
            }));
        }
    }

    private void PostPhoneEvent(Process sender, string line)
    {
        if (IsDisposed) return;
        try
        {
            BeginInvoke(new Action(() =>
            {
                if (IsDisposed || sender != phoneBridge) return;
                try
                {
                    view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { kind = "iphone-result", reply = json.DeserializeObject(line) }));
                }
                catch (ArgumentException) { }
            }));
        }
        catch (InvalidOperationException) { }
    }

    private void SaveRoute(AppRequest request)
    {
        try
        {
            if (String.IsNullOrWhiteSpace(request.content)) return;
            using (var dialog = new SaveFileDialog())
            {
                dialog.Title = "Export GPX for Xcode";
                dialog.Filter = "GPS Exchange Format (*.gpx)|*.gpx";
                dialog.DefaultExt = "gpx";
                dialog.AddExtension = true;
                dialog.RestoreDirectory = true;
                dialog.OverwritePrompt = true;
                dialog.FileName = Regex.IsMatch(request.file ?? "", @"\A[a-zA-Z0-9-]{1,100}\.gpx\z") ? request.file : "route.gpx";
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                File.WriteAllText(dialog.FileName, request.content, new UTF8Encoding(false));
                Report("GPX saved. Open it in Xcode on your Mac.");
            }
        }
        catch (Exception error)
        {
            Report("GPX export failed. " + error.Message);
        }
    }

    private void Report(string message)
    {
        view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { kind = "export-result", message }));
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            routeServices.Dispose();
            phoneClock.Dispose();
            if (phoneBridge != null)
            {
                if (!phoneBridge.HasExited) phoneBridge.StandardInput.Close();
                phoneBridge.Dispose();
            }
        }
        base.Dispose(disposing);
    }

    private sealed class AppRequest
    {
        public string kind { get; set; }
        public string file { get; set; }
        public string content { get; set; }
        public int id { get; set; }
        public string path { get; set; }
        public string query { get; set; }
        public string action { get; set; }
        public double? lat { get; set; }
        public double? lon { get; set; }
    }
}
