// ==UserScript==
// @name         Chess Bot (Safari iOS - Ultimate Arrow)
// @namespace    http://tampermonkey.net/
// @version      6.0
// @description  Gợi ý nước đi và vẽ mũi tên đè lên toàn màn hình
// @match        https://www.chess.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // 1. Tạo bảng hiển thị gợi ý
    const ui = document.createElement('div');
    ui.style.cssText = `
        position: fixed; bottom: 20px; left: 20px;
        background: rgba(0, 0, 0, 0.85); color: #00ff00;
        padding: 12px 20px; border-radius: 8px; z-index: 2147483647;
        font-family: -apple-system, sans-serif; font-size: 16px;
        font-weight: bold; pointer-events: none;
        box-shadow: 0 4px 6px rgba(0,0,0,0.3);
    `;
    ui.innerText = '🤖 ChessBot: Đang khởi động...';
    document.body.appendChild(ui);

    let stockfish = null;
    let currentFen = "";
    let isThinking = false;

    // 2. Khởi tạo Stockfish
    async function initStockfish() {
        try {
            ui.innerText = '🤖 Đang tải Engine...';
            const response = await fetch('https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js');
            const scriptText = await response.text();
            const blob = new Blob([scriptText], { type: 'application/javascript' });
            stockfish = new Worker(URL.createObjectURL(blob));

            stockfish.onmessage = function (event) {
                const msg = event.data;
                if (typeof msg === 'string' && msg.startsWith('bestmove')) {
                    const bestMove = msg.split(' ')[1];
                    if (bestMove && bestMove !== '(none)') {
                        const from = bestMove.substring(0, 2);
                        const to = bestMove.substring(2, 4);
                        
                        ui.innerText = `💡 Nước đi: ${from} ➔ ${to}`;
                        ui.style.color = '#00ff00';
                        
                        // Đợi DOM ổn định rồi vẽ mũi tên
                        setTimeout(() => drawArrow(from, to), 150); 
                    } else {
                        ui.innerText = `💡 Hết nước đi!`;
                    }
                    isThinking = false;
                }
            };
            stockfish.postMessage('uci');
            ui.innerText = '🤖 ChessBot: Sẵn sàng!';
            ui.style.color = '#ffffff';
        } catch (error) {
            ui.innerText = '❌ Lỗi tải Engine!';
            ui.style.color = '#ff0000';
        }
    }

    // 3. Hàm vẽ mũi tên (Sử dụng Overlay toàn màn hình)
    function drawArrow(from, to) {
        // Xóa mũi tên cũ
        const oldOverlay = document.getElementById('chessbot-overlay');
        if (oldOverlay) oldOverlay.remove();

        const board = document.querySelector('wc-chess-board');
        if (!board) return;

        // Lấy vị trí thực tế của bàn cờ trên màn hình
        const rect = board.getBoundingClientRect();
        const size = rect.width / 8;

        // Tạo một lớp Overlay phủ toàn màn hình (Fixed)
        const overlay = document.createElement('div');
        overlay.id = 'chessbot-overlay';
        overlay.style.cssText = `position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 2147483647;`;

        const isFlipped = board.classList.contains('flipped');
        
        // Tính toán tọa độ ô cờ
        function getCoords(square) {
            const file = square.charCodeAt(0) - 97; 
            const rank = parseInt(square[1]) - 1; 
            return {
                x: isFlipped ? 7 - file : file,
                y: isFlipped ? rank : 7 - rank
            };
        }

        const fromC = getCoords(from);
        const toC = getCoords(to);
        
        // Tính tọa độ X, Y (cộng thêm vị trí bàn cờ trên màn hình)
        const fromX = rect.left + (fromC.x * size) + (size / 2);
        const fromY = rect.top + (fromC.y * size) + (size / 2);
        const toX = rect.left + (toC.x * size) + (size / 2);
        const toY = rect.top + (toC.y * size) + (size / 2);

        // Tính góc xoay của mũi tên
        const angle = Math.atan2(toY - fromY, toX - fromX) * 180 / Math.PI;
        const arrowLength = Math.sqrt(Math.pow(toX - fromX, 2) + Math.pow(toY - fromY, 2));
        
        // Vẽ thân mũi tên (Dùng thẻ div xoay góc để chống lỗi hiển thị trên Safari)
        const line = document.createElement('div');
        line.style.cssText = `
            position: absolute;
            left: ${fromX}px; top: ${fromY}px;
            width: ${arrowLength}px; height: ${size * 0.2}px;
            background: rgba(0, 255, 0, 0.8);
            transform-origin: 0 50%;
            transform: rotate(${angle}deg) translateY(-50%);
            border-radius: ${size * 0.1}px;
        `;

        // Vẽ đầu mũi tên (Hình tam giác)
        const head = document.createElement('div');
        head.style.cssText = `
            position: absolute;
            left: ${toX}px; top: ${toY}px;
            width: 0; height: 0;
            border-top: ${size * 0.3}px solid transparent;
            border-bottom: ${size * 0.3}px solid transparent;
            border-left: ${size * 0.4}px solid rgba(0, 255, 0, 0.8);
            transform: translate(-30%, -50%) rotate(${angle}deg);
        `;

        overlay.appendChild(line);
        overlay.appendChild(head);
        document.body.appendChild(overlay);
    }

    // 4. Lấy FEN
    function getFen() {
        const board = document.querySelector('wc-chess-board');
        if (board && board.game && typeof board.game.getFEN === 'function') {
            return board.game.getFEN();
        }
        return null;
    }

    // 5. Phân tích
    function analyze(fen) {
        const oldOverlay = document.getElementById('chessbot-overlay');
        if (oldOverlay) oldOverlay.remove(); 

        if (!stockfish || isThinking || !fen || fen === currentFen) return;
        currentFen = fen;
        isThinking = true;
        ui.innerText = '⏳ Đang tính...';
        ui.style.color = '#ffff00';
        
        stockfish.postMessage('setoption name Skill Level value 20');
        stockfish.postMessage(`position fen ${fen}`);
        stockfish.postMessage('go depth 15'); 
    }

    // 6. Theo dõi thay đổi
    function startObserver() {
        const board = document.querySelector('wc-chess-board');
        if (!board) return;

        const observer = new MutationObserver(() => {
            const fen = getFen();
            if (fen) analyze(fen);
        });

        observer.observe(board, { attributes: true, childList: true, subtree: true });
        
        // Tự động xóa mũi tên nếu người dùng cuộn trang (tránh bị lệch vị trí)
        window.addEventListener('scroll', () => {
            const oldOverlay = document.getElementById('chessbot-overlay');
            if (oldOverlay) oldOverlay.remove();
        }, { passive: true });

        const initialFen = getFen();
        if (initialFen) analyze(initialFen);
    }

    // 7. Khởi chạy
    window.addEventListener('load', () => {
        initStockfish();
        setTimeout(startObserver, 2000);
    });

})();
