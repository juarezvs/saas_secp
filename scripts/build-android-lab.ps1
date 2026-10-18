param(
    [Parameter(Mandatory=$true)][string]$LabBaseUrl,
    [Parameter(Mandatory=$true)][string]$PublicCaCertificate,
    [string]$AndroidSdk = "$PSScriptRoot/../.tmp/android-sdk",
    [string]$FlutterSdk = "$PSScriptRoot/../.tmp/flutter",
    [string]$ArtifactDirectory = "$PSScriptRoot/../outputs/mobile"
)
$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path "$PSScriptRoot/..").Path
$ArtifactDirectory = [System.IO.Path]::GetFullPath($ArtifactDirectory)
$endpoint = [Uri]$LabBaseUrl
if ($endpoint.Scheme -ne 'https' -or $endpoint.UserInfo -or $endpoint.AbsolutePath -ne '/' -or $endpoint.Query -or $endpoint.Fragment) {
    throw 'Informe somente a origem HTTPS de desenvolvimento, sem caminho, usuário ou senha.'
}
$certificate = Get-Content -LiteralPath $PublicCaCertificate -Raw
if ($certificate -notmatch 'BEGIN CERTIFICATE' -or $certificate -match 'PRIVATE KEY') { throw 'Use somente o certificado público da CA de desenvolvimento.' }
$publicTarget = Join-Path $repository 'apps/mobile/android/app/src/laboratorioDebug/res/raw/lab_ca.crt'
New-Item -ItemType Directory -Path (Split-Path $publicTarget) -Force | Out-Null
Copy-Item -LiteralPath $PublicCaCertificate -Destination $publicTarget -Force
$env:ANDROID_HOME = (Resolve-Path $AndroidSdk).Path
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = Join-Path $repository '.tmp/gradle'
$flutter = Join-Path (Resolve-Path $FlutterSdk).Path 'bin/flutter.bat'
(Get-Process -Id $PID).PriorityClass = 'BelowNormal'
Push-Location (Join-Path $repository 'apps/mobile')
try {
    # Windows PowerShell 5 turns native stderr warnings into error records.
    # Flutter/JDK warnings are not build failures; use the actual process exit code.
    $nativePreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & $flutter build apk --debug --split-per-abi --target-platform android-arm64 --flavor laboratorio -t lib/main_lab.dart "--dart-define=LAB_BASE_URL=$($endpoint.GetLeftPart([System.UriPartial]::Authority))" --no-pub
        $buildExitCode = $LASTEXITCODE
    } finally { $ErrorActionPreference = $nativePreference }
    if ($buildExitCode -ne 0) { throw 'A compilação do APK de laboratório falhou.' }
    New-Item -ItemType Directory -Path $ArtifactDirectory -Force | Out-Null
    $target = Join-Path $ArtifactDirectory 'secp-laboratorio-android-arm64.apk'
    Copy-Item -LiteralPath 'build/app/outputs/flutter-apk/app-arm64-v8a-laboratorio-debug.apk' -Destination $target -Force
    (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant() | Set-Content -LiteralPath "$target.sha256" -Encoding ASCII
    Write-Output "APK de teste gerado em $target. Não é uma versão institucional de produção."
} finally { Pop-Location }
