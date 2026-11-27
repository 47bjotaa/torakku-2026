param([Parameter(Mandatory=$true)][string]$Inventory,[int]$Limit=0)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$operationMethod=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Read-Operation($Operation,[type]$ResultType){$task=$operationMethod.MakeGenericMethod($ResultType).Invoke($null,@($Operation));$task.Wait();return $task.Result}
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if($null -eq $engine){throw 'No hay un idioma OCR instalado.'}
$items=Get-Content -LiteralPath $Inventory -Raw -Encoding UTF8 | ConvertFrom-Json
$done=0
foreach($item in $items){
 if(-not $item.ocr_image){continue}
 $target=[IO.Path]::ChangeExtension($item.ocr_image,'.ocr.json')
 if(Test-Path -LiteralPath $target){continue}
 $file=Read-Operation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($item.ocr_image)) ([Windows.Storage.StorageFile])
 $stream=Read-Operation ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
 try{
  $decoder=Read-Operation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap=Read-Operation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  try{
   $result=Read-Operation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
   $lines=@($result.Lines | ForEach-Object { @{text=$_.Text;words=@($_.Words | ForEach-Object { @{text=$_.Text;x=$_.BoundingRect.X;y=$_.BoundingRect.Y;width=$_.BoundingRect.Width;height=$_.BoundingRect.Height} })} })
   @{text=$result.Text;lines=$lines} | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $target -Encoding UTF8
  }finally{$bitmap.Dispose()}
 }finally{$stream.Dispose()}
 $done++;if($done%20 -eq 0){Write-Output "Cabeceras leidas: $done"}
 if($Limit -gt 0 -and $done -ge $Limit){break}
}
Write-Output "OCR completado: $done cabeceras nuevas."
