"""Frames of series.py (stdin) to a clip Chromium can take as its camera: series.py 3 9 | clip.py out.mjpeg"""
import sys
import cv2
import numpy as np
with open(sys.argv[1], "wb") as f:
    while sys.stdin.buffer.readline():
        im = np.frombuffer(sys.stdin.buffer.read(768 * 1024 * 3), np.uint8).reshape(1024, 768, 3)
        f.write(cv2.imencode(".jpg", im[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes() * 8)
