$p = Join-Path $PSScriptRoot 'sqltables/socadditionalvalues_rows.sql'
$t = Get-Content -Raw -Path $p
$needle = "'Graham', 'Neeld'"
$i = $t.IndexOf($needle)
if ($i -ge 0) {
    $s = [Math]::Max(0, $i - 250)
    $len = [Math]::Min(1200, $t.Length - $s)
    Write-Output $t.Substring($s, $len)
} else {
    Write-Output 'NOT_FOUND'
}
Write-Output '---'
Write-Output ('HAS_FOREIGNFLAGS=' + ($t.Contains('foreignflags')))
