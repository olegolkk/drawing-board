from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import uuid
import json
from typing import Dict, List

app = FastAPI(title="Collaborative Drawing Board", version="1.0.0")

app.mount("/static", StaticFiles(directory="app/static"), name="static")
templates = Jinja2Templates(directory="app/templates")


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}
        self.drawing_data: Dict[str, List[Dict]] = {}

    async def connect(self, websocket: WebSocket, room_id: str):
        await websocket.accept()
        if room_id not in self.active_connections:
            self.active_connections[room_id] = []
            self.drawing_data[room_id] = []

        self.active_connections[room_id].append(websocket)

        for data in self.drawing_data[room_id]:
            await websocket.send_json(data)

    def disconnect(self, websocket: WebSocket, room_id: str):
        if room_id in self.active_connections:
            self.active_connections[room_id].remove(websocket)
            if not self.active_connections[room_id]:
                del self.active_connections[room_id]
                del self.drawing_data[room_id]

    async def broadcast(self, message: dict, room_id: str):
        if room_id in self.active_connections:
            for connection in self.active_connections[room_id]:
                try:
                    await connection.send_json(message)
                except:
                    self.disconnect(connection, room_id)


manager = ConnectionManager()


@app.get("/", response_class=HTMLResponse)
async def home(request: Request):
    """Главная страница с созданием комнаты"""
    return templates.TemplateResponse("index.html", {"request": request})


@app.get("/room/{room_id}", response_class=HTMLResponse)
async def room(request: Request, room_id: str):
    """Страница комнаты для рисования"""
    return templates.TemplateResponse("room.html", {"request": request, "room_id": room_id})


@app.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):
    await manager.connect(websocket, room_id)
    try:
        while True:
            data = await websocket.receive_json()

            # Сохраняем данные рисования
            if room_id not in manager.drawing_data:
                manager.drawing_data[room_id] = []

            manager.drawing_data[room_id].append(data)

            # Рассылаем всем участникам комнаты
            await manager.broadcast(data, room_id)

    except WebSocketDisconnect:
        manager.disconnect(websocket, room_id)
        await manager.broadcast({"type": "user_left", "message": "User disconnected"}, room_id)


@app.get("/api/create-room")
async def create_room():
    """Создать новую комнату и вернуть ID"""
    room_id = str(uuid.uuid4())[:8]
    return {"room_id": room_id, "url": f"/room/{room_id}"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)