# One-time setup of the every-2-hours Weed Scout refresh on this PC.
# Run in PowerShell:  & "$HOME\Weed Scout\local\setup-runner.ps1"
# It makes its own copy of the project (~\weed-scout-runner), so the refresh never touches files you're editing,
# and registers the "Weed Scout refresh" task (runs while you're signed in; catches up after sleep).
$ErrorActionPreference = 'Stop'
foreach ($cmd in 'git', 'node') {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { throw "$cmd isn't installed. Install Git (git-scm.com) and Node.js LTS (nodejs.org), then run this again." }
}
$runner = Join-Path $HOME 'weed-scout-runner'
if (-not (Test-Path (Join-Path $runner '.git'))) {
  Write-Host "Copying the project to $runner ..."
  git clone -q https://github.com/rwardensky/weed-scout.git $runner
} else { git -C $runner pull -q }
# reuse this copy's caches (Reddit archive, store pages) if there are any, so the first run is quicker
$here = Split-Path -Parent $PSScriptRoot
if ((Test-Path (Join-Path $here 'cache')) -and -not (Test-Path (Join-Path $runner 'cache'))) { Copy-Item (Join-Path $here 'cache') (Join-Path $runner 'cache') -Recurse }

# sign in to GitHub now, while you're watching: the scheduled runs are hidden and can't show a sign-in window
Write-Host 'Checking that this PC can save to GitHub (a GitHub sign-in window may open; finish it) ...'
git -C $runner push --dry-run -q origin HEAD:main
if ($LASTEXITCODE -ne 0) { throw "This PC couldn't sign in to GitHub. Run the setup again and finish the GitHub sign-in." }

$vbs = Join-Path $runner 'local\run-hidden.vbs'
$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbs`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 2)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 3) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Weed Scout refresh' -Action $action -Trigger $trigger -Settings $settings -Force `
  -Description "Refreshes Weed Scout prices and stock every 2 hours and pushes them to GitHub ($runner\local\refresh.ps1). Log: $runner\local\refresh.log" | Out-Null
$info = Get-ScheduledTaskInfo -TaskName 'Weed Scout refresh'
Write-Host "Done. First refresh at $($info.NextRunTime), then every 2 hours. Log: $runner\local\refresh.log"
Write-Host 'The first run takes longer (up to an hour) while it builds its caches.'
