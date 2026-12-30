# Servidor local minimo (Windows PowerShell, sin instalar nada). Ctrl+C para salir.
param([int]$Port = 5173, [switch]$Open)

$root = $PSScriptRoot + [IO.Path]::DirectorySeparatorChar
$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.webp' = 'image/webp'
  '.png'  = 'image/png'
}
$url = "http://localhost:$Port/"
$listener = New-Object Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() } catch {
  Write-Host "No se pudo abrir el puerto ${Port}: puede que el juego ya este abierto en $url"
  exit 1
}
Write-Host "Listo: $url  (cierra esta ventana para parar)"
if ($Open) { Start-Process $url }

try {
  while ($listener.IsListening) {
    # Espera con tiempo limite para que Ctrl+C responda.
    $pending = $listener.GetContextAsync()
    while (-not $pending.Wait(200)) { }
    $context = $pending.Result
    $response = $context.Response
    try {
      $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
      if ($path -eq '') { $path = 'index.html' }
      $file = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $path))
      # Nunca servir nada fuera de la carpeta del juego.
      if ($file.StartsWith($root) -and [IO.File]::Exists($file)) {
        $type = $types[[IO.Path]::GetExtension($file)]
        if (-not $type) { $type = 'application/octet-stream' }
        $bytes = [IO.File]::ReadAllBytes($file)
        $response.ContentType = $type
        $response.Headers.Add('Cache-Control', 'no-store')
        $response.ContentLength64 = $bytes.Length
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $response.StatusCode = 404
      }
    } catch {
      Write-Host "Peticion fallida: $_"
    } finally {
      try { $response.Close() } catch { }
    }
  }
} finally {
  $listener.Stop()
}
