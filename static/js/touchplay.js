// Turn/threat HUD, first-visit rules, capture highlights and touch-friendly zoom for mmochess.Game.
window.BMCTouch = (function () {
    "use strict";
    var RULES_KEY = 'bmcRulesSeen';
    var MIN_TAP_PX = 30;
    var FOCUS_CELL_PX = 42;
    var COLORS = {1: '#f5f5f5', 2: '#222', 3: '#3b2bd6', 4: '#e02b2b', 5: '#2fae2f', 6: '#22c7c7'};
    var css =
        '.bmc-hud{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 10px;' +
        'background:rgba(255,255,255,.96);border-bottom:1px solid #ddd;font:600 16px/1.25 Helvetica,Arial,sans-serif;color:#222;text-align:left}' +
        '.bmc-chip{flex:0 0 auto;width:22px;height:22px;border-radius:50%;border:2px solid #555;box-shadow:0 0 0 2px #fff inset}' +
        '.bmc-turn{flex:1 1 auto;min-width:0}' +
        '.bmc-turn small{display:block;font-weight:400;font-size:13px;color:#555}' +
        '.bmc-hud--mine{background:#fff7d6;border-bottom-color:#e2b500}' +
        '.bmc-hud--threat{background:#ffe3e3;border-bottom-color:#d32f2f}' +
        '.bmc-hud--threat .bmc-turn{color:#b71c1c}' +
        '.bmc-help{flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:1px solid #bbb;background:#fff;font:700 20px/1 Helvetica,Arial,sans-serif;color:#333}' +
        '.gameon-board td:has(.chess-piece--selected){box-shadow:inset 0 0 0 4px #ffd400;background:#b8860b}' +
        '.gameon-board td.ws-cell-highlight{background-image:radial-gradient(circle,rgba(255,255,255,.75) 0 18%,transparent 20%),linear-gradient(#3fb63e,#2f8f35)}' +
        '.gameon-board td.ws-cell-highlight.bmc-capture{background:#e85b5b;box-shadow:inset 0 0 0 4px #8b0000}' +
        '.gameon-board td.bmc-king-threat{background:#ff4d4d;box-shadow:inset 0 0 0 4px #7a0000;animation:bmcPulse 1s ease-in-out infinite alternate}' +
        '.gameon-board td.bmc-attacker{box-shadow:inset 0 0 0 3px #ff4d4d}' +
        '@keyframes bmcPulse{from{filter:brightness(1)}to{filter:brightness(1.35)}}' +
        '@media (prefers-reduced-motion:reduce){.gameon-board td.bmc-king-threat{animation:none}}' +
        '.bmc-rules-back{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}' +
        '.bmc-rules{background:#fff;color:#222;max-width:460px;width:100%;max-height:calc(100vh - 24px);overflow:auto;border-radius:14px;padding:18px 18px 14px;' +
        'font:16px/1.45 Helvetica,Arial,sans-serif;text-align:left;box-shadow:0 8px 30px rgba(0,0,0,.4)}' +
        '.bmc-rules h2{margin:0 0 10px;font-size:22px;color:#a0521d}' +
        '.bmc-rules ul{padding-left:20px;margin:0 0 12px}.bmc-rules li{margin:0 0 6px}' +
        '.bmc-rules button{display:block;width:100%;min-height:48px;border:0;border-radius:24px;background:#3a3f8f;color:#fff;font:700 18px Helvetica,Arial,sans-serif}';

    function injectCss() {
        if (document.getElementById('bmc-touch-css')) return;
        var s = document.createElement('style');
        s.id = 'bmc-touch-css';
        s.textContent = css;
        document.head.appendChild(s);
    }

    function colorName(n) {
        var c = window.mmochess && mmochess.playerNumToColorName[n];
        return c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Player ' + n;
    }

    function storageGet(k) {
        try { return window.localStorage.getItem(k); } catch (e) { return null; }
    }

    function storageSet(k, v) {
        try { window.localStorage.setItem(k, v); } catch (e) {}
    }

    function isTouch() {
        return (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
    }

    function rulesHtml(level) {
        var multi = level.num_players > 2;
        var you = level.num_human_players > 1 ?
            'Pass the device: ' + level.num_human_players + ' players share this screen, taking turns in colour order.' :
            'You play <b>White</b>' + (multi ? ' (top-left army). The other ' + (level.num_players - 1) + ' armies are computer players.' : ' against a computer Black.');
        return '<div class="bmc-rules" role="dialog" aria-modal="true" aria-labelledby="bmc-rules-title">' +
            '<h2 id="bmc-rules-title">How to play</h2><ul>' +
            '<li>' + you + '</li>' +
            '<li>Pieces move like normal chess. Pawns face outwards and can also step sideways, which turns them to face that way; they capture diagonally.</li>' +
            '<li><b>Capture a king and its whole army joins you.</b> Last army standing wins.</li>' +
            '<li>There is no check rule, so a king can be taken. The bar above the board turns red when your king is attacked.</li>' +
            '<li>Tap one of your pieces, then tap a green square to move. Red squares are captures.</li>' +
            (isTouch() ? '<li>Pinch or use + / Fit to zoom; drag to pan. Tapping the zoomed-out board zooms in where you tap.</li>' :
                '<li>Ctrl + scroll or the + / Fit buttons zoom the board.</li>') +
            '</ul><button type="button" class="bmc-rules-ok">Got it, let\'s play</button></div>';
    }

    function showRules(level) {
        if (document.querySelector('.bmc-rules-back')) return;
        var back = document.createElement('div');
        back.className = 'bmc-rules-back';
        back.innerHTML = rulesHtml(level);
        function close(e) {
            if (e && e.target !== back && !e.target.closest('.bmc-rules-ok')) return;
            storageSet(RULES_KEY, '1');
            back.remove();
            document.removeEventListener('keydown', onKey);
        }
        function onKey(e) { if (e.key === 'Escape') close(); }
        back.addEventListener('click', close);
        document.addEventListener('keydown', onKey);
        document.body.appendChild(back);
        var ok = back.querySelector('.bmc-rules-ok');
        if (ok) ok.focus();
    }

    function threats(game, player) {
        var tiles = game.board && game.board.tiles;
        if (!tiles) return null;
        var king = null, i;
        for (i = 0; i < tiles.length; i++) {
            if (tiles[i].playerNum == player && tiles[i].type === 'king') { king = tiles[i]; break; }
        }
        if (!king) return {king: null, attackers: []};
        var attackers = [];
        for (i = 0; i < tiles.length; i++) {
            var t = tiles[i];
            if (!t.playerNum || t.playerNum == player || typeof t.getAllowedMoves !== 'function') continue;
            var moves = t.getAllowedMoves(t.playerNum);
            for (var m = 0; m < moves.length; m++) {
                if (moves[m] === king) { attackers.push(t); break; }
            }
        }
        return {king: king, attackers: attackers};
    }

    function enhance(game, level) {
        var board = game.board;
        var W = level.width;
        var hud = null, marked = [], frame = 0;

        var origHighlight = board.highlightMoves;
        board.highlightMoves = function (moves) {
            origHighlight(moves);
            var me = game.players_turn;
            for (var i = 0; i < moves.length; i++) {
                if (moves[i].playerNum && moves[i].playerNum != me && board._cells) {
                    var td = board._cells[moves[i].yPos * W + moves[i].xPos];
                    if (td) td.classList.add('bmc-capture');
                }
            }
        };
        var origClear = board.clearHighlighting;
        board.clearHighlighting = function () {
            var hl = board._highlighted || [];
            for (var i = 0; i < hl.length; i++) hl[i].classList.remove('bmc-capture');
            origClear();
        };

        function mark(tile, cls) {
            var td = board._cells && board._cells[tile.yPos * W + tile.xPos];
            if (td) { td.classList.add(cls); marked.push([td, cls]); }
        }

        function update() {
            frame = 0;
            if (!hud || game.destroyed) return;
            for (var i = 0; i < marked.length; i++) marked[i][0].classList.remove(marked[i][1]);
            marked.length = 0;
            var turn = game.players_turn;
            var humanTurn = turn <= level.num_human_players;
            var watch = humanTurn ? turn : 1;
            var th = threats(game, watch);
            var chip = hud.querySelector('.bmc-chip');
            var text = hud.querySelector('.bmc-turn');
            chip.style.background = COLORS[turn] || '#999';
            var who = level.num_human_players > 1 ? colorName(watch) + '\'s' : 'Your';
            var main, sub = '';
            if (th && !th.king) {
                main = level.num_human_players > 1 ? colorName(watch) + ' has been conquered' : 'Your army was conquered';
                sub = 'Go back and start a new game to try again.';
            } else if (humanTurn) {
                main = level.num_human_players > 1 ? colorName(turn) + ' to move' : 'Your turn (White)';
                sub = 'Tap a piece, then a green square';
            } else {
                main = colorName(turn) + ' is moving…';
                sub = 'Computer turn';
            }
            var danger = th && th.king && th.attackers.length > 0;
            if (danger) {
                main = who + ' king is under attack!';
                sub = th.attackers.length + ' attacker' + (th.attackers.length > 1 ? 's' : '') + ' (red outline). Move the king or block.';
                mark(th.king, 'bmc-king-threat');
                for (i = 0; i < th.attackers.length; i++) mark(th.attackers[i], 'bmc-attacker');
            }
            text.innerHTML = '';
            text.appendChild(document.createTextNode(main));
            var s = document.createElement('small');
            s.textContent = sub;
            text.appendChild(s);
            hud.classList.toggle('bmc-hud--mine', humanTurn && !danger);
            hud.classList.toggle('bmc-hud--threat', !!danger);
            hud.setAttribute('data-turn', turn);
            hud.setAttribute('data-threat', danger ? th.attackers.length : 0);
        }

        function schedule() {
            if (!frame) frame = requestAnimationFrame(update);
        }

        var eh = game.endHandler;
        var origNext = eh.nextTurn;
        eh.nextTurn = function () {
            var r = origNext.apply(eh, arguments);
            schedule();
            return r;
        };

        function focusOwnArmy(z) {
            var th = threats(game, 1);
            if (!th || !th.king || !z.natural || !z.natural.w) return;
            var natCell = z.natural.w / W;
            if (natCell * z.fit >= MIN_TAP_PX) return;
            z.refreshMetrics();
            var s = Math.min(3, FOCUS_CELL_PX / natCell);
            z.s = s;
            z.x = z.vw / 2 - (th.king.xPos + 0.5) * natCell * s;
            z.y = z.vh / 2 - (th.king.yPos + 0.5) * natCell * s;
            z.clamp();
            z.schedule();
        }

        function attachTapZoom(z) {
            z.view.addEventListener('touchstart', function (e) {
                if (e.touches.length !== 1 || e.target.closest('.bz-controls')) return;
                if (z.s > z.fit + 0.001 || !z.natural || !z.natural.w) return;
                var natCell = z.natural.w / W;
                if (natCell * z.s >= MIN_TAP_PX) return;
                e.stopPropagation();
                if (e.cancelable) e.preventDefault();
                z.refreshMetrics();
                var t = e.touches[0];
                z.zoomAt(Math.min(3, FOCUS_CELL_PX / natCell), t.clientX - z.rect.left, t.clientY - z.rect.top);
            }, {capture: true, passive: false});
        }

        var origRender = game.render;
        game.render = function (target) {
            var r = origRender.apply(game, arguments);
            var root = game.$html && game.$html[0];
            if (root && !root.querySelector('.bmc-hud')) {
                hud = document.createElement('div');
                hud.className = 'bmc-hud';
                hud.setAttribute('role', 'status');
                hud.setAttribute('aria-live', 'polite');
                hud.innerHTML = '<span class="bmc-chip"></span><span class="bmc-turn"></span>' +
                    '<button type="button" class="bmc-help" aria-label="How to play">?</button>';
                root.insertBefore(hud, root.firstChild);
                hud.querySelector('.bmc-help').addEventListener('click', function () { showRules(level); });
                update();
            }
            var z = window.BoardZoom && BoardZoom.current();
            if (z && !z.bmcTouch) {
                z.bmcTouch = true;
                attachTapZoom(z);
                if (isTouch()) {
                    var tries = 0;
                    (function wait() {
                        if (game.destroyed) return;
                        if (z.natural && z.natural.w) focusOwnArmy(z);
                        else if (tries++ < 40) requestAnimationFrame(wait);
                    })();
                }
            }
            if (!storageGet(RULES_KEY)) showRules(level);
            return r;
        };

        game.bmcUpdateHud = update;
        game.bmcThreats = threats;
        return game;
    }

    injectCss();
    if (window.mmochess && typeof mmochess.Game === 'function') {
        var OrigGame = mmochess.Game;
        mmochess.Game = function (level) {
            return enhance(new OrigGame(level), level);
        };
    }
    return {showRules: showRules, threats: threats, RULES_KEY: RULES_KEY};
})();
