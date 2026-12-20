// Turn/threat HUD, first-visit rules, capture highlights, game-over screen, jump-to-king and fit-to-window zoom for mmochess.Game.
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
        '.bmc-rules button{display:block;width:100%;min-height:48px;border:0;border-radius:24px;background:#3a3f8f;color:#fff;font:700 18px Helvetica,Arial,sans-serif}' +
        '.bmc-king{flex:0 0 auto;min-width:44px;height:44px;padding:0 10px;border-radius:22px;border:1px solid #bbb;background:#fff;font:700 15px/1 Helvetica,Arial,sans-serif;color:#333;white-space:nowrap}' +
        '.bmc-king span{font-size:22px;vertical-align:-3px}.bmc-king:disabled{opacity:.4}' +
        '.bmc-again{flex:0 0 auto;min-height:44px;padding:0 14px;border:0;border-radius:22px;background:#3a3f8f;color:#fff;font:700 15px Helvetica,Arial,sans-serif}' +
        '.bmc-hud:not(.bmc-hud--over) .bmc-again{display:none}' +
        '.bmc-hud--over{background:#e8ecff;border-bottom-color:#3a3f8f}' +
        '.gameon-board td.bmc-king-flash{box-shadow:inset 0 0 0 5px #ffd400;animation:bmcPulse .4s ease-in-out 4 alternate}' +
        '@media (max-width:480px){.bmc-king b{display:none}.bmc-hud{gap:6px;padding:6px 8px}}' +
        '.bmc-over{background:#fff;color:#222;max-width:440px;width:100%;border-radius:16px;padding:22px 20px 16px;text-align:center;' +
        'font:16px/1.45 Helvetica,Arial,sans-serif;box-shadow:0 10px 34px rgba(0,0,0,.45)}' +
        '.bmc-over h2{margin:0 0 6px;font-size:30px}.bmc-over--win h2{color:#1f7a1f}.bmc-over--lose h2{color:#b71c1c}' +
        '.bmc-over p{margin:0 0 12px}.bmc-over dl{display:flex;justify-content:center;gap:18px;margin:0 0 16px}' +
        '.bmc-over dt{font-size:13px;color:#666}.bmc-over dd{margin:0;font-size:22px;font-weight:700}' +
        '.bmc-over button,.bmc-over a{display:block;width:100%;min-height:48px;margin:0 0 8px;border-radius:24px;font:700 18px/48px Helvetica,Arial,sans-serif;text-decoration:none;box-sizing:border-box}' +
        '.bmc-over .bmc-over-again{border:0;background:#3a3f8f;color:#fff}' +
        '.bmc-over .bmc-over-view{border:1px solid #bbb;background:#fff;color:#333}' +
        '.bmc-over a{color:#3a3f8f;font-weight:600;font-size:16px;line-height:40px;min-height:40px}';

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

    function restartGame() {
        var r = window.APP && APP.router;
        var name = r && r.routes && r.routes[location.pathname.replace(/^\/+|\/+$/g, '')];
        if (name && typeof r[name] === 'function') r[name]();
        else location.reload();
    }

    function esc(t) {
        var d = document.createElement('div');
        d.textContent = t;
        return d.innerHTML;
    }

    function enhance(game, level) {
        var board = game.board;
        var W = level.width;
        var hud = null, marked = [], frame = 0;
        var stats = {moves: 0, captures: 0, armies: 0, start: Date.now(), takenBy: {}};
        var over = null;

        function alive() {
            var a = {}, n = 0, tiles = board.tiles || [];
            for (var i = 0; i < tiles.length; i++) {
                var p = tiles[i].playerNum;
                if (p && !a[p]) { a[p] = true; n++; }
            }
            return {set: a, n: n};
        }

        function outcome() {
            var a = alive(), humans = level.num_human_players, humanAlive = [], h;
            for (h = 1; h <= humans; h++) if (a.set[h]) humanAlive.push(h);
            if (!humanAlive.length) return {win: false, winner: null, a: a};
            if (a.n === 1) return {win: true, winner: humanAlive[0], a: a};
            return null;
        }

        function fmtTime(ms) {
            var s = Math.round(ms / 1000), m = Math.floor(s / 60);
            return m + ':' + ('0' + (s % 60)).slice(-2);
        }

        function showOver(res) {
            over = res;
            game.bmcOver = res;
            if (window.evutils && evutils.hideModal) { try { evutils.hideModal(); } catch (e) {} }
            var hot = level.num_human_players > 1;
            var title, msg;
            if (res.win) {
                title = hot ? colorName(res.winner) + ' wins!' : 'Victory!';
                msg = (hot ? colorName(res.winner) : 'You') + ' conquered every enemy army.';
            } else {
                title = 'Defeated';
                var by = stats.takenBy[1];
                msg = hot ? 'Every human army was conquered.' :
                    (by ? colorName(by) + ' captured your king and took your army.' : 'Your army was conquered.');
            }
            var back = document.createElement('div');
            back.className = 'bmc-rules-back bmc-over-back';
            back.innerHTML = '<div class="bmc-over ' + (res.win ? 'bmc-over--win' : 'bmc-over--lose') + '" role="dialog" aria-modal="true" aria-labelledby="bmc-over-title">' +
                '<h2 id="bmc-over-title">' + esc(title) + '</h2><p>' + esc(msg) + '</p>' +
                '<dl><div><dt>Your moves</dt><dd>' + stats.moves + '</dd></div><div><dt>Captures</dt><dd>' + stats.captures + '</dd></div>' +
                '<div><dt>Armies taken</dt><dd>' + stats.armies + '</dd></div><div><dt>Time</dt><dd>' + fmtTime(Date.now() - stats.start) + '</dd></div></dl>' +
                '<button type="button" class="bmc-over-again">Play again</button>' +
                '<button type="button" class="bmc-over-view">View board</button>' +
                '<a href="/" class="bmc-over-menu">Main menu</a></div>';
            back.querySelector('.bmc-over-again').addEventListener('click', function () { back.remove(); restartGame(); });
            back.querySelector('.bmc-over-view').addEventListener('click', function () { back.remove(); });
            document.body.appendChild(back);
            back.querySelector('.bmc-over-again').focus();
            schedule();
        }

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
            var danger = !over && th && th.king && th.attackers.length > 0;
            if (over) {
                main = over.win ? (level.num_human_players > 1 ? colorName(over.winner) + ' wins!' : 'Victory! Every army is yours') : 'Game over: defeated';
                sub = '';
            }
            hud.classList.toggle('bmc-hud--over', !!over);
            var kb = hud.querySelector('.bmc-king');
            if (kb) kb.disabled = !(th && th.king);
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
            hud.classList.toggle('bmc-hud--mine', humanTurn && !danger && !over);
            hud.classList.toggle('bmc-hud--threat', !!danger);
            hud.setAttribute('data-turn', turn);
            hud.setAttribute('data-threat', danger ? th.attackers.length : 0);
        }

        function schedule() {
            if (!frame) frame = requestAnimationFrame(update);
        }

        var eh = game.endHandler;
        var origNext = eh.nextTurn;
        var origTurnEnd = eh.turnEnd;
        eh.turnEnd = function (startTile, endTile) {
            var sp = startTile && startTile.playerNum, ep = endTile && endTile.playerNum;
            if (sp && sp <= level.num_human_players) {
                stats.moves++;
                if (ep && ep != sp) stats.captures++;
                if (endTile.type === 'king' && ep != sp) stats.armies++;
            }
            if (endTile && endTile.type === 'king' && ep && ep != sp) stats.takenBy[ep] = sp;
            return origTurnEnd.apply(eh, arguments);
        };
        eh.nextTurn = function (skipped) {
            if (over || game.destroyed) return;
            var res = outcome();
            if (res) { showOver(res); return; }
            var r = origNext.apply(eh, arguments);
            var guard = 0, a = alive().set;
            while (!game.destroyed && game.players_turn <= level.num_human_players && !a[game.players_turn] && guard++ < level.num_players) {
                r = origNext.call(eh, 0);
            }
            schedule();
            return r;
        };

        function zoomTo(z, tile, cellPx) {
            if (!z || !z.natural || !z.natural.w) return false;
            var natCell = z.natural.w / W;
            z.refreshMetrics();
            var s = Math.max(z.s, Math.min(3, cellPx / natCell));
            z.s = s;
            z.x = z.vw / 2 - (tile.xPos + 0.5) * natCell * s;
            z.y = z.vh / 2 - (tile.yPos + 0.5) * natCell * s;
            z.clamp();
            z.schedule();
            return true;
        }

        function jumpToKing() {
            var turn = game.players_turn;
            var th = threats(game, turn <= level.num_human_players ? turn : 1);
            if (!th || !th.king) return;
            var z = window.BoardZoom && BoardZoom.current();
            if (!zoomTo(z, th.king, FOCUS_CELL_PX)) {
                var c = board._cells && board._cells[th.king.yPos * W + th.king.xPos];
                if (c) c.scrollIntoView({block: 'center', inline: 'center'});
            }
            var td = board._cells && board._cells[th.king.yPos * W + th.king.xPos];
            if (td) {
                td.classList.remove('bmc-king-flash');
                void td.offsetWidth;
                td.classList.add('bmc-king-flash');
                setTimeout(function () { td.classList.remove('bmc-king-flash'); }, 1800);
            }
        }

        function fitHeight(z) {
            var proto = Object.getPrototypeOf(z);
            z.reset = function () {
                proto.reset.call(z);
                var n = z.natural;
                if (!n || !n.w || !n.h) return;
                var top = z.view.getBoundingClientRect().top + (window.pageYOffset || 0);
                var fh = (window.innerHeight - top - 6) / n.h;
                if (fh >= z.fit || fh * n.w / W < 14) { z.view.style.width = ''; return; }
                z.fit = fh;
                z.view.style.height = Math.floor(n.h * fh) + 'px';
                z.view.style.width = Math.floor(n.w * fh) + 'px';
                z.refreshMetrics();
                z.s = fh; z.x = 0; z.y = 0;
                z.clamp();
                z.schedule();
            };
            if (z.natural && z.natural.w) z.reset();
            var lastTop = null, frames = 0;
            (function watchTop() {
                if (game.destroyed || z.destroyed || frames++ > 120) return;
                var top = Math.round(z.view.getBoundingClientRect().top + (window.pageYOffset || 0));
                if (lastTop !== null && top !== lastTop && z.natural && z.natural.w && z.s <= z.fit + 0.001) z.reset();
                lastTop = top;
                requestAnimationFrame(watchTop);
            })();
        }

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
                    '<button type="button" class="bmc-again">Play again</button>' +
                    '<button type="button" class="bmc-king" aria-label="Jump to my king" title="Jump to my king"><span>&#9812;</span> <b>My king</b></button>' +
                    '<button type="button" class="bmc-help" aria-label="How to play">?</button>';
                root.insertBefore(hud, root.firstChild);
                hud.querySelector('.bmc-help').addEventListener('click', function () { showRules(level); });
                hud.querySelector('.bmc-king').addEventListener('click', jumpToKing);
                hud.querySelector('.bmc-again').addEventListener('click', restartGame);
                update();
            }
            var z = window.BoardZoom && BoardZoom.current();
            if (z && !z.bmcTouch) {
                z.bmcTouch = true;
                fitHeight(z);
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
        game.bmcJumpToKing = jumpToKing;
        game.bmcCheckOver = function () { var r = outcome(); if (r && !over) showOver(r); return r; };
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
