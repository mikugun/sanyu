param(
    [string]$Jdk = "$env:USERPROFILE/.jdks/jbr-17.0.14",
    [string]$Sdk = "$env:LOCALAPPDATA/Android/Sdk"
)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$previousJava = $env:JAVA_HOME
$previousSanyuJava = $env:SANYU_JAVA_HOME
Push-Location -LiteralPath $project
try {
    if (!(Test-Path -LiteralPath "$Jdk/bin/java.exe")) { throw 'Specify an installed JDK 17 with -Jdk.' }
    if (!(Test-Path -LiteralPath "$Sdk/platforms/android-34/android.jar")) { throw 'Specify an Android SDK with platform 34 using -Sdk.' }
    $env:JAVA_HOME = (Resolve-Path -LiteralPath $Jdk).Path
    $env:SANYU_JAVA_HOME = $env:JAVA_HOME
    $sdkPath = (Resolve-Path -LiteralPath $Sdk).Path.Replace('\','/')
    [IO.File]::WriteAllText((Join-Path $project 'android/local.properties'),"sdk.dir=$sdkPath`n")
    & node scripts/prepare-android-signing.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Signing setup failed.' }
    & node node_modules/typescript/bin/tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw 'Type check failed.' }
    & node node_modules/vite/bin/vite.js build --config vite.mobile.config.ts
    if ($LASTEXITCODE -ne 0) { throw 'Mobile assets failed to build.' }
    & ./android/gradlew.bat -p android assembleRelease assembleDiagnostic lint --no-daemon --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'Android build or lint failed.' }
    $version = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
    $output = Join-Path $project 'artifacts/android'
    New-Item -ItemType Directory -Force -Path $output | Out-Null
    foreach ($variant in @('release','diagnostic')) {
        $source = Join-Path $project "android/app/build/outputs/apk/$variant/app-$variant.apk"
        & "$Sdk/build-tools/34.0.0/apksigner.bat" verify --verbose $source
        if ($LASTEXITCODE -ne 0) { throw "APK signature verification failed: $variant" }
        $suffix = if ($variant -eq 'diagnostic') { '-diagnostic' } else { '' }
        $name = "sanyu-v$version$suffix.apk"
        $apk = Join-Path $output $name
        Copy-Item -LiteralPath $source -Destination $apk
        $hash = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant()
        [IO.File]::WriteAllText("$apk.sha256","$hash  $name`n")
        Write-Output "APK: $apk"
        Write-Output "Bytes: $((Get-Item -LiteralPath $apk).Length)"
    }
} finally {
    $env:JAVA_HOME = $previousJava
    $env:SANYU_JAVA_HOME = $previousSanyuJava
    Pop-Location
}
