<#
  Creates a new post (or draft) with the front matter filled in.
  Run from VS Code: Terminal > Run Task... > "New post" / "New draft".
  Or directly:  .\tools\new-post.ps1 -Title "My post title" [-Draft]
#>
param(
  [Parameter(Mandatory = $true)][string]$Title,
  [switch]$Draft
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

# "Troubleshooting B2B: AADSTS50020!" -> "troubleshooting-b2b-aadsts50020"
$slug = $Title.ToLowerInvariant().Normalize([Text.NormalizationForm]::FormD)
$slug = ($slug -replace '\p{Mn}', '') -replace ("['" + [char]0x2019 + "]"), '' -replace '[^a-z0-9]+', '-'
$slug = $slug.Trim('-')
if ($slug.Length -gt 60) { $slug = $slug.Substring(0, 60).TrimEnd('-') }
if (-not $slug) { throw "Could not make a file name from the title '$Title'." }

$now = Get-Date
$folder = if ($Draft) { '_drafts' } else { '_posts' }
$name = if ($Draft) { "$slug.md" } else { "$($now.ToString('yyyy-MM-dd'))-$slug.md" }
$path = Join-Path $root "$folder\$name"
if (Test-Path $path) { throw "$folder\$name already exists." }
New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null

$offset = [TimeZoneInfo]::Local.GetUtcOffset($now)
$sign = if ($offset -lt [TimeSpan]::Zero) { '-' } else { '+' }
$tz = '{0}{1:00}{2:00}' -f $sign, [Math]::Abs($offset.Hours), [Math]::Abs($offset.Minutes)
$safeTitle = $Title -replace '\\', '\\' -replace '"', '\"'

$text = @"
---
title: "$safeTitle"
date: $($now.ToString('yyyy-MM-dd HH:mm:ss')) $tz
categories: [Azure]
tags: []
---

Write the post here. Paste screenshots straight in with Ctrl+V.

"@
[IO.File]::WriteAllText($path, ($text -replace "`r`n", "`n"), (New-Object Text.UTF8Encoding $false))
Write-Host "Created $folder\$name"

$code = Get-Command code -ErrorAction SilentlyContinue
if ($code) { & $code.Source --reuse-window $path }
