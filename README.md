# FaceTrack - Face Recognition Attendance System

A web-based face recognition attendance system built with HTML, CSS, JavaScript, and face-api.js.

## Features

- **Dashboard**: Overview of attendance statistics with charts
- **Face Attendance**: Real-time face recognition for marking attendance
- **Live Face Register**: Register new students with face embeddings
- **Student Details**: View student information and attendance history

## Quick Start

1. **Download Models**: Run the PowerShell script to download required model files:
   ```powershell
   powershell -ExecutionPolicy Bypass -File download_models.ps1
   ```

2. **Open the App**: Open `index.html` in a modern web browser (Chrome, Edge, Firefox)

3. **Test Models**: Click "Test Models" on the Dashboard to verify everything is working

4. **Start Camera**: Navigate to "Face Attendance" and click "Start Camera"

## Troubleshooting

### "Models not loaded" Error

If you see "Models not loaded" status:

1. **Check Model Files**: Ensure all model files are in the `/models` directory:
   - `tiny_face_detector_model-weights_manifest.json`
   - `tiny_face_detector_model-shard1`
   - `face_recognition_model-weights_manifest.json`
   - `face_recognition_model-shard1`
   - `face_recognition_model-shard2`
   - `face_landmark_68_model-weights_manifest.json`
   - `face_landmark_68_model-shard1`

2. **Download Missing Models**: Run the download script:
   ```powershell
   powershell -ExecutionPolicy Bypass -File download_models.ps1
   ```

3. **Browser Compatibility**: Use Chrome, Edge, or Firefox with hardware acceleration enabled

4. **WebGL Support**: The app requires WebGL support. Try:
   - Enabling hardware acceleration in your browser
   - Updating your graphics drivers
   - Using a different browser

5. **Test Buttons**: Use the "Test Models" and "Test Camera" buttons on the Dashboard to diagnose issues

### Camera Issues

If the camera doesn't start:

1. **Permissions**: Allow camera access when prompted
2. **Browser Settings**: Check if camera access is blocked in browser settings
3. **Other Apps**: Close other applications that might be using the camera
4. **Test Camera**: Use the "Test Camera" button on the Dashboard

### Performance Issues

- **CPU Mode**: If WebGL is not available, the app will use CPU mode (slower but functional)
- **Model Loading**: Models are loaded from CDN if local files fail
- **Browser**: Use Chrome or Edge for best performance

## File Structure

```
face_recognition/
├── index.html          # Main HTML file
├── app.js              # Application logic
├── styles.css          # Styling
├── data/
│   └── students.json   # Sample student data
├── models/             # Face detection models
└── vendor/
    └── face-api.min.js # Face recognition library
```

## Technical Details

- **Face Detection**: Uses face-api.js with TinyFaceDetector
- **Face Recognition**: Uses face-api.js with FaceRecognitionNet
- **Storage**: Local browser storage (localStorage)
- **Charts**: Chart.js for attendance visualization
- **Models**: Pre-trained neural network models for face detection and recognition

## Browser Support

- Chrome 60+ (recommended)
- Edge 79+
- Firefox 55+
- Safari 11+ (limited support)

Requires WebGL support and camera access permissions.
