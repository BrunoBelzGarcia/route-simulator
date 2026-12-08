param(
    [string]$Destination = (Join-Path $PSScriptRoot 'dist'),
    [ValidateSet('x64', 'x86')]
    [string]$Architecture = 'x64',
    [string]$WebViewSdk
)
$ErrorActionPreference = 'Stop'
$version = '1.0.3537.50'
if (!$WebViewSdk) {
    $dependencies = Join-Path $PSScriptRoot '.build'
    $WebViewSdk = Join-Path $dependencies "webview2-$version"
    if (!(Test-Path (Join-Path $WebViewSdk 'lib/net462/Microsoft.Web.WebView2.Core.dll'))) {
        New-Item -ItemType Directory -Path $dependencies -Force | Out-Null
        $archive = Join-Path $dependencies "webview2-$version.zip"
        Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $archive -UseBasicParsing
        Expand-Archive $archive $WebViewSdk -Force
    }
}
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (!(Test-Path $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe' }
$libraries = Join-Path $WebViewSdk 'lib/net462'
New-Item -ItemType Directory -Path $Destination -Force | Out-Null
$Destination = (Resolve-Path $Destination).Path
$appPath = Join-Path $Destination 'Route Simulator.exe'
$compilerArgs = @('/nologo', '/target:winexe', "/platform:$Architecture", "/out:$appPath",
    "/win32icon:$(Join-Path $PSScriptRoot 'RouteSimulator.ico')",
    "/win32manifest:$(Join-Path $PSScriptRoot 'RouteSimulator.manifest')",
    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.Web.Extensions.dll', '/reference:System.Net.Http.dll',
    "/reference:$(Join-Path $libraries 'Microsoft.Web.WebView2.Core.dll')",
    "/reference:$(Join-Path $libraries 'Microsoft.Web.WebView2.WinForms.dll')",
    (Join-Path $PSScriptRoot 'Program.cs'))
& $compiler @compilerArgs
if ($LASTEXITCODE -ne 0) { throw "C# compilation failed ($LASTEXITCODE)." }
Copy-Item (Join-Path $PSScriptRoot 'RouteSimulator.config') "$appPath.config" -Force
Copy-Item (Join-Path $libraries 'Microsoft.Web.WebView2.Core.dll') $Destination -Force
Copy-Item (Join-Path $libraries 'Microsoft.Web.WebView2.WinForms.dll') $Destination -Force
Copy-Item (Join-Path $WebViewSdk "runtimes/win-$Architecture/native/WebView2Loader.dll") $Destination -Force
Copy-Item (Join-Path $PSScriptRoot 'assets') $Destination -Recurse -Force
Copy-Item (Join-Path $PSScriptRoot 'iphone_bridge.py'), (Join-Path $PSScriptRoot 'Setup-iPhone.ps1') $Destination -Force
$licenses = Join-Path $Destination 'licenses'
New-Item -ItemType Directory -Path $licenses -Force | Out-Null
Copy-Item (Join-Path $WebViewSdk 'LICENSE.txt') (Join-Path $licenses 'WebView2-LICENSE.txt') -Force
Copy-Item (Join-Path $WebViewSdk 'NOTICE.txt') (Join-Path $licenses 'WebView2-NOTICE.txt') -Force
Copy-Item (Join-Path $PSScriptRoot 'GPL-3.0.txt') $licenses -Force
Write-Output $appPath
