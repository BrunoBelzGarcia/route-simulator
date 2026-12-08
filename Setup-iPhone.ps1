$ErrorActionPreference = 'Stop'
$environment = Join-Path $PSScriptRoot '.iphone-venv'
py -m venv $environment
if ($LASTEXITCODE -ne 0) { throw 'Could not set up Python. Install Python for Windows with the Python launcher.' }
& (Join-Path $environment 'Scripts/python.exe') -m pip install 'pymobiledevice3==11.71.0'
if ($LASTEXITCODE -ne 0) { throw 'Could not install the iPhone bridge dependency.' }
Write-Output 'iPhone USB tools are ready. Open Route Simulator and choose Connect iPhone.'
