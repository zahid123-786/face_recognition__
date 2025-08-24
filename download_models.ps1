# Download missing face-api.js model file
$url = "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights/face_landmark_68_model-shard1"
$output = "models/face_landmark_68_model-shard1"

Write-Host "Downloading face_landmark_68_model-shard1..."
try {
    Invoke-WebRequest -Uri $url -OutFile $output -UseBasicParsing
    Write-Host "Download completed successfully!"
    
    # Check file size
    $fileInfo = Get-Item $output
    Write-Host "File size: $($fileInfo.Length) bytes"
} catch {
    Write-Host "Download failed: $($_.Exception.Message)"
}
