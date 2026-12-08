---
title: SafeBite Detection API
emoji: 
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

YOLOv8-powered object detection API for kitchen hygiene gear.

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | Home page |
| `/health` | GET | API status |
| `/classes` | GET | List all classes |
| `/detect` | POST | Detect objects in image |
| `/docs` | GET | Interactive Swagger UI |

```python
import requests

url   = "https://YOUR_SPACE_URL/detect"
files = {"file": open("image.jpg", "rb")}
resp  = requests.post(url, files=files, params={"confidence": 0.5})
print(resp.json())
```
