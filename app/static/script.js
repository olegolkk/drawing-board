class DrawingApp {
    constructor(roomId) {
        this.roomId = roomId;
        this.socket = null;
        this.isDrawing = false;
        this.currentTool = 'pen';
        this.currentColor = '#000000';
        this.lineWidth = 5;
        this.lastX = 0;
        this.lastY = 0;

        this.init();
    }

    init() {
        this.setupCanvas();
        this.setupWebSocket();
        this.setupEventListeners();
    }

    setupCanvas() {
        this.canvas = document.getElementById('drawingCanvas');
        this.ctx = this.canvas.getContext('2d');

        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight - 60; // Account for toolbar
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
    }

    setupWebSocket() {
        this.socket = new WebSocket(`ws://${window.location.host}/ws/${this.roomId}`);

        this.socket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            this.drawRemote(data);
        };

        this.socket.onopen = () => {
            console.log('Connected to drawing room');
        };
    }

    setupEventListeners() {
        // Mouse events
        this.canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        this.canvas.addEventListener('mousemove', (e) => this.draw(e));
        this.canvas.addEventListener('mouseup', () => this.stopDrawing());
        this.canvas.addEventListener('mouseout', () => this.stopDrawing());

        // Touch events for mobile
        this.canvas.addEventListener('touchstart', (e) => this.startDrawing(e.touches[0]));
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.draw(e.touches[0]);
        });
        this.canvas.addEventListener('touchend', () => this.stopDrawing());

        // Tool buttons
        document.querySelectorAll('.tool').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.tool').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.currentTool = e.target.dataset.tool;
            });
        });

        // Color picker
        document.getElementById('colorPicker').addEventListener('change', (e) => {
            this.currentColor = e.target.value;
        });

        // Clear button
        document.getElementById('clearBtn').addEventListener('click', () => {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.socket.send(JSON.stringify({
                type: 'clear',
                room: this.roomId
            }));
        });
    }

    startDrawing(e) {
        this.isDrawing = true;
        const rect = this.canvas.getBoundingClientRect();
        this.lastX = e.clientX - rect.left;
        this.lastY = e.clientY - rect.top;
    }

    draw(e) {
        if (!this.isDrawing) return;

        const rect = this.canvas.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const currentY = e.clientY - rect.top;

        this.ctx.strokeStyle = this.currentColor;
        this.ctx.lineWidth = this.lineWidth;

        this.ctx.beginPath();
        this.ctx.moveTo(this.lastX, this.lastY);
        this.ctx.lineTo(currentX, currentY);
        this.ctx.stroke();

        // Send drawing data to server
        const drawingData = {
            type: 'draw',
            tool: this.currentTool,
            color: this.currentColor,
            lineWidth: this.lineWidth,
            from: { x: this.lastX, y: this.lastY },
            to: { x: currentX, y: currentY },
            room: this.roomId
        };

        this.socket.send(JSON.stringify(drawingData));

        this.lastX = currentX;
        this.lastY = currentY;
    }

    drawRemote(data) {
        if (data.type === 'clear') {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            return;
        }

        this.ctx.strokeStyle = data.color;
        this.ctx.lineWidth = data.lineWidth;

        this.ctx.beginPath();
        this.ctx.moveTo(data.from.x, data.from.y);
        this.ctx.lineTo(data.to.x, data.to.y);
        this.ctx.stroke();
    }

    stopDrawing() {
        this.isDrawing = false;
    }
}

// Room creation and joining
function createRoom() {
    fetch('/api/create-room')
        .then(response => response.json())
        .then(data => {
            window.location.href = data.url;
        });
}

function joinRoom() {
    const roomId = document.getElementById('roomIdInput').value;
    if (roomId) {
        window.location.href = `/room/${roomId}`;
    }
}

function copyRoomLink() {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
        alert('Ссылка скопирована! Отправьте её другу :)');
    });
}

// Initialize drawing app when in room
if (window.location.pathname.startsWith('/room/')) {
    const roomId = window.location.pathname.split('/').pop();
    window.addEventListener('load', () => {
        new DrawingApp(roomId);
    });
}