param(
  [string]$DataDir,
  [string]$OutDir,
  [switch]$SkipDownload
)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding $false
$site = 'jasonfritts.me'

$posts = Get-Content "$DataDir\posts.json" -Raw -Encoding utf8 | ConvertFrom-Json
$tags  = @{}; (Get-Content "$DataDir\tags.json" -Raw -Encoding utf8 | ConvertFrom-Json) | ForEach-Object { $tags[[int]$_.id] = [System.Net.WebUtility]::HtmlDecode($_.name) }
$cats  = @{}; (Get-Content "$DataDir\cats.json" -Raw -Encoding utf8 | ConvertFrom-Json) | ForEach-Object { $cats[[int]$_.id] = [System.Net.WebUtility]::HtmlDecode($_.name) }

New-Item -ItemType Directory -Force "$OutDir\_posts" | Out-Null
$script:downloads = @{}   # local path -> remote url
$script:warnings = New-Object System.Collections.Generic.List[string]

function Fix-Url([string]$u) {
  if (-not $u) { return $u }
  # unwrap Outlook safelinks
  if ($u -match 'safelinks\.protection\.outlook\.com/\?url=([^&]+)') { $u = [Uri]::UnescapeDataString($Matches[1]) }
  # same-site links become root-relative
  if ($u -match "^https?://(www\.)?$([regex]::Escape($site))(/.*)?$") {
    $path = $Matches[2]; if (-not $path) { $path = '/' }
    if ($path -like '/wp-content/uploads/*') { $script:downloads[$path] = "https://www.$site$path" }
    return $path
  }
  return $u
}

function Esc-Text([string]$t) {
  $t = $t -replace '\\(?=[\\`*_{}\[\]()#+\-.!|<>])', '\\'
  $t = $t -replace '\*', '\*'
  $t = $t -replace '\|', '\|'
  $t = $t -replace '<', '&lt;'
  $t = $t -replace '\[', '\[' -replace '\]', '\]'
  return $t
}

function Get-ImageInfo($img, [string]$slug, [ref]$counter) {
  $src = $img.GetAttribute('src')
  $best = $src; $bestW = 0
  $srcset = $img.GetAttribute('srcset')
  if ($srcset) {
    foreach ($part in $srcset -split ',\s*') {
      if ($part -match '^(\S+)\s+(\d+)w$') { if ([int]$Matches[2] -gt $bestW) { $bestW = [int]$Matches[2]; $best = $Matches[1] } }
    }
  }
  if ($best -like 'data:*') {
    if ($best -notmatch '^data:image/(\w+);base64,(.+)$') { $script:warnings.Add("$slug : unreadable data URI"); return $null }
    $ext = $Matches[1]; if ($ext -eq 'jpeg') { $ext = 'jpg' }
    $counter.Value++
    $rel = "/wp-content/uploads/inline/$slug-$($counter.Value).$ext"
    $file = Join-Path $OutDir ($rel.TrimStart('/') -replace '/', '\')
    New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
    [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($Matches[2]))
    $url = $rel
  } else {
    $url = Fix-Url ($best -replace '^http://', 'https://')
  }
  $w = $img.GetAttribute('width'); $h = $img.GetAttribute('height')
  $style = $img.GetAttribute('style')
  if ($style -match 'width:\s*(\d+)px') { $w = $Matches[1]; if ($style -match 'height:\s*(\d+)px') { $h = $Matches[1] } else { $h = '' } }
  return @{ url = $url; alt = $img.GetAttribute('alt'); w = $w; h = $h }
}

function Image-Md($info) {
  $md = "![$($info.alt)]($($info.url))"
  $attrs = @()
  if ($info.w) { $attrs += "width=`"$($info.w)`"" }
  if ($info.h) { $attrs += "height=`"$($info.h)`"" }
  if ($attrs) { $md += "{: $($attrs -join ' ') }" }
  return $md
}

function Inline($node, [string]$slug, [ref]$counter) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($c in $node.ChildNodes) {
    if ($c.NodeType -eq 'Text' -or $c.NodeType -eq 'SignificantWhitespace' -or $c.NodeType -eq 'Whitespace') {
      [void]$sb.Append((Esc-Text ($c.Value -replace '[\r\n\t ]+', ' ')))
      continue
    }
    if ($c.NodeType -ne 'Element') { continue }
    $name = $c.LocalName.ToLower()
    switch ($name) {
      { $_ -in 'strong','b' } {
        $inner = Inline $c $slug $counter
        if ($inner.Trim()) { $lead = if ($inner -match '^\s') { ' ' } else { '' }; $trail = if ($inner -match '\s$') { ' ' } else { '' }; [void]$sb.Append("$lead**$($inner.Trim())**$trail") }
        else { [void]$sb.Append($inner) }
      }
      { $_ -in 'em','i' } {
        $inner = Inline $c $slug $counter
        if ($inner.Trim()) { $lead = if ($inner -match '^\s') { ' ' } else { '' }; $trail = if ($inner -match '\s$') { ' ' } else { '' }; [void]$sb.Append("$lead*$($inner.Trim())*$trail") }
        else { [void]$sb.Append($inner) }
      }
      'code' { $t = $c.InnerText; $tick = if ($t -match '`') { '``' } else { '`' }; [void]$sb.Append("$tick$t$tick") }
      'br'   { [void]$sb.Append("<br>") }
      'img'  { $info = Get-ImageInfo $c $slug $counter; if ($info) { [void]$sb.Append((Image-Md $info)) } }
      'a' {
        $href = Fix-Url $c.GetAttribute('href')
        $imgs = $c.SelectNodes('.//img')
        if ($imgs.Count -gt 0 -and -not $c.InnerText.Trim()) { [void]$sb.Append((Inline $c $slug $counter)) }
        else {
          $inner = (Inline $c $slug $counter).Trim()
          if (-not $inner) { $inner = $href }
          $safeHref = $href.Replace(' ', '%20').Replace(')', '%29')
          [void]$sb.Append('[' + $inner + '](' + $safeHref + ')')
        }
      }
      default { [void]$sb.Append((Inline $c $slug $counter)) }  # span, u, mark, cite, etc.
    }
  }
  return $sb.ToString()
}

function Code-Text($node) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($c in $node.ChildNodes) {
    if ($c.NodeType -eq 'Element') {
      if ($c.LocalName -eq 'br') { [void]$sb.Append("`n") } else { [void]$sb.Append((Code-Text $c)) }
    } elseif ($c.Value) { [void]$sb.Append($c.Value) }
  }
  return $sb.ToString()
}

function Guess-Lang([string]$code) {
  if ($code -match '(?m)^\s*(\$\w+\s*=|(Get|Set|New|Remove|Connect|Install|Import|Update|Add)-\w+)') { return 'powershell' }
  if ($code -match '(?m)^\s*az\s+\w+') { return 'shell' }
  if ($code -match '^\s*[\{\[]' -and $code -match '":\s') { return 'json' }
  if ($code -match '^\s*(GET|POST|PATCH|PUT|DELETE)\s+https?://') { return 'http' }
  return ''
}

function Split-Para([string]$t) {
  # pull images out onto their own lines; tidy leading/trailing <br>
  $res = New-Object System.Collections.Generic.List[string]
  $parts = [regex]::Split($t, '(!\[[^\]]*\]\([^)]*\)(?:\{:[^}]*\})?)')
  foreach ($part in $parts) {
    $x = ($part -replace '^(\s*<br>\s*)+', '' -replace '(\s*<br>\s*)+$', '' -replace ' {2,}', ' ').Trim()
    if ($x) { $res.Add($x) }
  }
  return ,$res
}

function Blocks($node, [string]$slug, [ref]$counter) {
  # returns array of markdown block strings
  $out = New-Object System.Collections.Generic.List[string]
  $buf = New-Object System.Text.StringBuilder   # loose inline content
  $flush = {
    $t = $buf.ToString().Trim()
    if ($t) { foreach ($x in (Split-Para $t)) { $out.Add($x) } }
    [void]$buf.Clear()
  }
  foreach ($c in $node.ChildNodes) {
    if ($c.NodeType -ne 'Element') {
      if ($c.Value -and $c.Value.Trim()) { [void]$buf.Append((Esc-Text ($c.Value -replace '\s+', ' '))) }
      continue
    }
    $name = $c.LocalName.ToLower()
    switch -Regex ($name) {
      '^p$' {
        & $flush
        if ($c.GetAttribute('style') -match 'font-size:\s*0') { break }
        $t = (Inline $c $slug $counter).Trim()
        foreach ($x in (Split-Para $t)) { $out.Add($x) }
      }
      '^h([1-6])$' {
        & $flush
        $lvl = [int]$Matches[1]; if ($lvl -lt 2) { $lvl = 2 }
        $t = (Inline $c $slug $counter).Trim() -replace '^\*\*(.*)\*\*$', '$1'
        if ($t) { $out.Add(('#' * $lvl) + " $t") }
      }
      '^(ol|ul)$' {
        & $flush
        $n = 1; if ($c.GetAttribute('start')) { $n = [int]$c.GetAttribute('start') }
        $items = New-Object System.Collections.Generic.List[string]
        foreach ($li in $c.ChildNodes) {
          if ($li.NodeType -ne 'Element' -or $li.LocalName -ne 'li') { continue }
          $marker = if ($name -eq 'ol') { "$n." } else { '-' }
          $pad = ' ' * ($marker.Length + 1)
          $sub = Blocks $li $slug $counter
          if (-not $sub -or $sub.Count -eq 0) { $sub = @('') }
          $lines = New-Object System.Collections.Generic.List[string]
          $first = $true
          foreach ($blk in $sub) {
            $blkLines = $blk -split "`n"
            if ($first) { $lines.Add("$marker " + $blkLines[0]); $rest = $blkLines | Select-Object -Skip 1; $first = $false }
            else { $lines.Add(''); $rest = $blkLines }
            foreach ($l in $rest) { if ($l) { $lines.Add($pad + $l) } else { $lines.Add('') } }
          }
          $items.Add(($lines -join "`n"))
          $n++
        }
        $loose = $items | Where-Object { $_ -match "`n`n" }
        $listMd = ($items -join $(if ($loose) { "`n`n" } else { "`n" }))
        $start = $c.GetAttribute('start')
        if ($name -eq 'ol' -and $start -and $start -ne '1') { $listMd += "`n{: start=`"$start`" }" }
        $out.Add($listMd)
      }
      '^pre$' {
        & $flush
        $code = [System.Net.WebUtility]::HtmlDecode((Code-Text $c)).TrimEnd() -replace "`r", ''
        $code = $code -replace '^\n+', ''
        $lang = Guess-Lang $code
        $fence = if ($code -match '```') { '````' } else { '```' }
        $out.Add("$fence$lang`n$code`n$fence")
      }
      '^blockquote$' {
        & $flush
        $sub = Blocks $c $slug $counter
        $q = ($sub -join "`n`n") -split "`n" | ForEach-Object { if ($_) { "> $_" } else { '>' } }
        $out.Add(($q -join "`n"))
      }
      '^figure$' {
        & $flush
        $iframe = $c.SelectSingleNode('.//iframe')
        $cap = $c.SelectSingleNode('.//figcaption')
        $capText = if ($cap) { (Inline $cap $slug $counter).Trim() } else { '' }
        $table = $c.SelectSingleNode('.//table')
        if ($iframe) {
          $src = $iframe.GetAttribute('src')
          if ($src -match 'youtube\.com/embed/([\w-]+)') { $out.Add("{% include embed/youtube.html id='$($Matches[1])' %}") }
          else { $out.Add("<iframe src=`"$src`" width=`"100%`" height=`"400`" frameborder=`"0`" allowfullscreen></iframe>"); $script:warnings.Add("$slug : non-YouTube iframe $src") }
        } elseif ($table) {
          $out.AddRange([string[]](Blocks $c $slug $counter | Where-Object { $_ -ne $capText }))
        } else {
          foreach ($img in $c.SelectNodes('.//img')) {
            $info = Get-ImageInfo $img $slug $counter
            if ($info) { $out.Add((Image-Md $info)) }
          }
        }
        if ($capText) { $out.Add("_$($capText)_") }
      }
      '^table$' {
        & $flush
        $rows = $c.SelectNodes('.//tr')
        $md = New-Object System.Collections.Generic.List[string]
        $i = 0
        foreach ($r in $rows) {
          $cells = @($r.SelectNodes('./td|./th') | ForEach-Object { ((Inline $_ $slug $counter).Trim() -replace '\s*<br>\s*', '<br>') })
          $md.Add('| ' + ($cells -join ' | ') + ' |')
          if ($i -eq 0) { $md.Add('|' + ((@('---') * $cells.Count) -join '|') + '|') }
          $i++
        }
        $out.Add(($md -join "`n"))
      }
      '^(div|figcaption|tbody|thead|section)$' {
        & $flush
        if ($name -eq 'figcaption') { break }
        $sub = Blocks $c $slug $counter
        if ($sub) { $out.AddRange([string[]]$sub) }
      }
      '^iframe$' {
        & $flush
        $src = $c.GetAttribute('src')
        if ($src -match 'youtube\.com/embed/([\w-]+)') { $out.Add("{% include embed/youtube.html id='$($Matches[1])' %}") }
      }
      '^li$' {
        # stray li outside list (shouldn't happen after fix-ups)
        & $flush
        $out.Add('- ' + (Inline $c $slug $counter).Trim())
      }
      default {
        # inline element at block level (e.g. text directly inside li)
        $tmp = ([xml]'<x/>')
        $imported = $tmp.ImportNode($c, $true); [void]$tmp.DocumentElement.AppendChild($imported)
        [void]$buf.Append((Inline $tmp.DocumentElement $slug $counter))
      }
    }
  }
  & $flush
  return ,$out
}

function Fix-UnclosedLi([string]$html) {
  return [regex]::Replace($html, '(<(ol|ul)\b[^>]*>)([\s\S]*?)(</\2>)', {
    param($m)
    $body = $m.Groups[3].Value
    if ($body -match '</li>') { return $m.Value }
    $parts = $body -split '<li>'
    $fixed = $parts[0] + (($parts | Select-Object -Skip 1 | ForEach-Object { "<li>$_</li>" }) -join '')
    return $m.Groups[1].Value + $fixed + $m.Groups[4].Value
  })
}

$report = New-Object System.Collections.Generic.List[string]
foreach ($p in $posts) {
  $slug = $p.slug
  $html = $p.content.rendered
  $html = Fix-UnclosedLi $html
  $html = $html -replace '<br\s*/?>', '<br/>' -replace '&nbsp;', '&#160;' -replace '<(img|hr|source|input)([^>]*?)\s*/?>', '<$1$2/>' -replace '\s(allowfullscreen|async|defer)(?=[\s>])', ' $1="$1"'
  # named HTML entities XML doesn't know
  $html = [regex]::Replace($html, '&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)(\w+);', { param($m) [System.Net.WebUtility]::HtmlDecode($m.Value) })
  [xml]$doc = "<root>$html</root>"
  $counter = 0
  $blocks = Blocks $doc.DocumentElement $slug ([ref]$counter)
  $body = ($blocks -join "`n`n")
  $body = $body -replace '&#160;| ', ' ' -replace '(?m)[ \t]+$', ''

  # keep Liquid from interpreting {{ }} / {% %} that appear in the post text
  if ($body -match '\{\{|\{%(?! include embed)') { $body = "{% raw %}`n$body`n{% endraw %}"; $script:warnings.Add("$slug : wrapped in raw (Liquid-like text)") }

  $title = [System.Net.WebUtility]::HtmlDecode($p.title.rendered)
  $local = [datetime]::Parse($p.date); $gmt = [datetime]::Parse($p.date_gmt)
  $off = $local - $gmt; $sign = if ($off -lt 0) { '-' } else { '+' }; $off = $off.Duration()
  $dateStr = $local.ToString('yyyy-MM-dd HH:mm:ss') + " $sign{0:00}{1:00}" -f $off.Hours, $off.Minutes
  $modStr = ([datetime]::Parse($p.modified)).ToString('yyyy-MM-dd HH:mm:ss') + " $sign{0:00}{1:00}" -f $off.Hours, $off.Minutes
  $catList = @($p.categories | ForEach-Object { $cats[[int]$_] } | Where-Object { $_ -and $_ -ne 'Uncategorized' })
  $tagList = @($p.tags | ForEach-Object { $tags[[int]$_] } | Where-Object { $_ })
  $yamlList = { param($l) '[' + (($l | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }) -join ', ') + ']' }

  $fm = @('---', "title: `"$($title -replace '\\','\\' -replace '"','\"')`"", "date: $dateStr")
  if ($p.modified -ne $p.date) { $fm += "last_modified_at: $modStr" }
  $fm += "categories: $(& $yamlList $catList)"
  $fm += "tags: $(& $yamlList $tagList)"
  # long slugs: shorter filename, original URL kept via slug override
  $fileSlug = $slug
  if ($slug.Length -gt 60) {
    $fileSlug = $slug.Substring(0, 60); $cut = $fileSlug.LastIndexOf('-'); if ($cut -gt 30) { $fileSlug = $fileSlug.Substring(0, $cut) }
    $fm += "slug: $slug"
  }
  $fm += '---'
  $md = ($fm -join "`n") + "`n`n" + $body + "`n"

  $file = Join-Path $OutDir "_posts\$($local.ToString('yyyy-MM-dd'))-$fileSlug.md"
  [IO.File]::WriteAllText($file, $md, $utf8)
  $report.Add("$($local.ToString('yyyy-MM-dd')) $slug  blocks=$($blocks.Count) inlineImgs=$counter")
}

if (-not $SkipDownload) {
  foreach ($k in $script:downloads.Keys) {
    $dest = Join-Path $OutDir ($k.TrimStart('/') -replace '/', '\')
    if (Test-Path $dest) { continue }
    New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
    try { Invoke-WebRequest -UseBasicParsing -Uri $script:downloads[$k] -OutFile $dest }
    catch { $script:warnings.Add("download failed: $k : $($_.Exception.Message)") }
  }
}

$report
"images referenced from site: $($script:downloads.Count)"
"--warnings--"; $script:warnings
