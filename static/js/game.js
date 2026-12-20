gameon.loadSound('theme', 'http://commondatastorage.googleapis.com/wordsmashing%2Fws-piano-theme2.mp3');
gameon.loadSound('score', '/gameon/static/music/star.mp3');
gameon.loadSound('win', '/gameon/static/music/winning-level.mp3');
gameon.loadSound('moved', '/static/music/moved-letter.m4a');
gameon.loadSound('moving', '/static/music/moving-letter.m4a');

function thGame(e, level, extra) {
    var p = {game: 'bigmultiplayerchess', level: level.mode || ('versus-' + level.num_human_players + 'p'),
        players: level.num_players, humans: level.num_human_players};
    for (var k in extra) p[k] = extra[k];
    try { window.th && window.th('track', e, p); } catch (x) {}
}

var mmochess = new (function () {
    "use strict";
    var self = {};

    self.playerNumToColorName = {
        1: 'white',
        2: 'black',
        3: 'blue',
        4: 'red',
        5: 'green',
        6: 'aqua'
    };

    self.playerColors = {1: '#e6e6e6', 2: '#111', 3: '#391ee2', 4: '#e6393f', 5: '#2ee527', 6: '#39e4d9'};

    self.Game = function (level) {
        var gameState = {};

        function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

        gameState.isHuman = function (playerNum) {
            return playerNum <= level.num_human_players;
        };

        // Turn/status bar above the board: whose move it is + every army's piece count.
        gameState.updateHud = function () {
            if (!gameState.$html || !gameState.board) return;
            var counts = {}, kings = {};
            for (var i = 0; i < gameState.board.tiles.length; i++) {
                var t = gameState.board.tiles[i];
                if (t.playerNum) {
                    counts[t.playerNum] = (counts[t.playerNum] || 0) + 1;
                    if (t.type === 'king') kings[t.playerNum] = true;
                }
            }
            var turn = gameState.players_turn;
            var name = capitalize(self.playerNumToColorName[turn]);
            var text;
            if (level.online) {
                var seat = level.online.seat;
                if (!seat) text = name + ' to move (watching)';
                else if (seat === turn) text = 'Your move \u2014 you are ' + name;
                else text = 'Waiting for ' + name + '\u2026';
            } else if (!gameState.isHuman(turn)) {
                text = name + ' (computer) is thinking\u2026';
            } else if (level.num_human_players === 1) {
                text = 'Your move \u2014 you are ' + name;
            } else {
                text = name + ' to move';
            }
            var $hud = gameState.$html.find('.mm-hud');
            $hud.toggleClass('mm-hud--ai', !gameState.isHuman(turn));
            $hud.find('.mm-hud__swatch').css('background-color', self.playerColors[turn]);
            $hud.find('.mm-hud__text').text(text);
            var chips = '';
            for (var p = 1; p <= level.num_players; p++) {
                var alive = !!counts[p] && !!kings[p];
                chips += '<span class="mm-hud__chip' + (p === turn ? ' mm-hud__chip--turn' : '') +
                    (alive ? '' : ' mm-hud__chip--out') + '" title="' + capitalize(self.playerNumToColorName[p]) +
                    (gameState.isHuman(p) ? '' : ' (computer)') + '">' +
                    '<i style="background:' + self.playerColors[p] + '"></i>' + (counts[p] || 0) + '</span>';
            }
            $hud.find('.mm-hud__players').html(chips);
        };

        function construct() {
            thGame('game_started', level);
            gameon.pauseAll();
//            gameon.loopSound("theme");

            gameState.players_turn = 1;
            var tiles;
            if (level.mode === 'classic1v1') {
                tiles = gameState.initClassic1v1Board();
            } else {
                tiles = gameState.initialBoardTiles();
            }
            gameState.board = new gameon.Board(level.width, level.height, tiles);

            var $html = $(evutils.render('game.jinja2'));
            gameState.board.render($html.find('.gameon-board'));
            gameState.destruct = function () {
                gameState.over = true;
                gameon.unblockUI();
                gameon.cleanBoards();
//                gameon.pauseSound("theme");
            };

            gameState.aiHandler = new gameState.AIHandler();


//            gameon.renderVolumeTo($html.find('.mm-volume'));

            gameState.endHandler = new gameState.EndHandler();
            gameState.endHandler.render($html.find('.mm-end-condition'));
            gameState.$html = $html;
            gameState.updateHud();


            if (typeof GAMESAPI === 'object') {
                GAMESAPI.beginGameSession(
                    function (response) {
                        // success callback.  response.statusCode == 200
                    },
                    function (response) {
                        // error handler callback.  response.statusCode != 200
                    }
                );
            }
        }

        gameState.initialBoardTiles = function () {
            var tiles = [];

            for (var i = 0; i < level.width * level.height; i++) {
                tiles.push(new EmptyTile());
            }
            //TODO automate init
//            for (var i = 0; i < level.num_players; i++) {
//                initPlayerAt(tiles, [2, 2], 1);
//            }
            initPlayerAt(tiles, [2, 2], 1);
            initPlayerAt(tiles, [14, 2], 2);
            initPlayerAt(tiles, [2, 14], 3);
            initPlayerAt(tiles, [14, 14], 4);
            initPlayerAt(tiles, [26, 14], 5);
            initPlayerAt(tiles, [26, 2], 6);

            return tiles;
        };
        function initPlayerAt(tiles, yxPos, playerNum) {
            var y = yxPos[0];
            var x = yxPos[1];
            // top row faces up
            tiles[y * level.width + x] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 1] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 2] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 3] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 4] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 5] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 6] = new MainTile("pawn", playerNum, false, 'up');
            tiles[y * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'up');

            // left column faces left
            tiles[(y + 1) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');
            tiles[(y + 2) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');
            tiles[(y + 3) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');
            tiles[(y + 4) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');
            tiles[(y + 5) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');
            tiles[(y + 6) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');
            tiles[(y + 7) * level.width + x] = new MainTile("pawn", playerNum, false, 'left');

            // bottom row faces down
            tiles[(y + 7) * level.width + x + 1] = new MainTile("pawn", playerNum, false, 'down');
            tiles[(y + 7) * level.width + x + 2] = new MainTile("pawn", playerNum, false, 'down');
            tiles[(y + 7) * level.width + x + 3] = new MainTile("pawn", playerNum, false, 'down');
            tiles[(y + 7) * level.width + x + 4] = new MainTile("pawn", playerNum, false, 'down');
            tiles[(y + 7) * level.width + x + 5] = new MainTile("pawn", playerNum, false, 'down');
            tiles[(y + 7) * level.width + x + 6] = new MainTile("pawn", playerNum, false, 'down');
            tiles[(y + 7) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'down');

            // right column faces right
            tiles[(y + 6) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'right');
            tiles[(y + 5) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'right');
            tiles[(y + 4) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'right');
            tiles[(y + 3) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'right');
            tiles[(y + 2) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'right');
            tiles[(y + 1) * level.width + x + 7] = new MainTile("pawn", playerNum, false, 'right');

            tiles[(y + 1) * level.width + x + 1] = new MainTile("castle", playerNum);

            tiles[(y + 1) * level.width + x + 2] = new MainTile("horse", playerNum);
            tiles[(y + 2) * level.width + x + 1] = new MainTile("horse", playerNum);

            tiles[(y + 1) * level.width + x + 3] = new MainTile("bishop", playerNum);
            tiles[(y + 3) * level.width + x + 1] = new MainTile("bishop", playerNum);

            tiles[(y + 1) * level.width + x + 4] = new MainTile("bishop", playerNum);
            tiles[(y + 4) * level.width + x + 1] = new MainTile("bishop", playerNum);

            tiles[(y + 1) * level.width + x + 5] = new MainTile("horse", playerNum);
            tiles[(y + 5) * level.width + x + 1] = new MainTile("horse", playerNum);

            tiles[(y + 1) * level.width + x + 6] = new MainTile("castle", playerNum);
            tiles[(y + 6) * level.width + x + 1] = new MainTile("castle", playerNum);

            tiles[(y + 2) * level.width + x + 6] = new MainTile("horse", playerNum);
            tiles[(y + 6) * level.width + x + 2] = new MainTile("horse", playerNum);

            tiles[(y + 3) * level.width + x + 6] = new MainTile("bishop", playerNum);
            tiles[(y + 6) * level.width + x + 3] = new MainTile("bishop", playerNum);

            tiles[(y + 4) * level.width + x + 6] = new MainTile("bishop", playerNum);
            tiles[(y + 6) * level.width + x + 4] = new MainTile("bishop", playerNum);

            tiles[(y + 5) * level.width + x + 6] = new MainTile("horse", playerNum);
            tiles[(y + 6) * level.width + x + 5] = new MainTile("horse", playerNum);

            tiles[(y + 6) * level.width + x + 6] = new MainTile("castle", playerNum);

            tiles[(y + 3) * level.width + x + 3] = new MainTile("queen", playerNum);
            tiles[(y + 4) * level.width + x + 4] = new MainTile("king", playerNum);
        }

        // Classic chess layout for 1v1 mode (standard chess + corner pawns on bigger board)
        function initClassicPlayer(tiles, row, playerNum, direction) {
            var pawnRow = (direction === 'up') ? row - 1 : row + 1; // pawns stand in front of the back rank
            var cornerPawnRow = row;
            var startX = 4; // Center the 8-piece lineup on a 16-wide board

            // Back row pieces: Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook
            tiles[row * level.width + startX + 0] = new MainTile("castle", playerNum, false, direction);
            tiles[row * level.width + startX + 1] = new MainTile("horse", playerNum, false, direction);
            tiles[row * level.width + startX + 2] = new MainTile("bishop", playerNum, false, direction);
            tiles[row * level.width + startX + 3] = new MainTile("queen", playerNum, false, direction);
            tiles[row * level.width + startX + 4] = new MainTile("king", playerNum, false, direction);
            tiles[row * level.width + startX + 5] = new MainTile("bishop", playerNum, false, direction);
            tiles[row * level.width + startX + 6] = new MainTile("horse", playerNum, false, direction);
            tiles[row * level.width + startX + 7] = new MainTile("castle", playerNum, false, direction);

            // Standard 8 pawns in front
            for (var i = 0; i < 8; i++) {
                tiles[pawnRow * level.width + startX + i] = new MainTile("pawn", playerNum, false, direction);
            }

            // Corner pawns flanking the rooks (2 on each side = 4 total extra pawns)
            // Left corner pawns
            tiles[cornerPawnRow * level.width + startX - 1] = new MainTile("pawn", playerNum, false, direction);
            tiles[cornerPawnRow * level.width + startX - 2] = new MainTile("pawn", playerNum, false, direction);
            // Right corner pawns
            tiles[cornerPawnRow * level.width + startX + 8] = new MainTile("pawn", playerNum, false, direction);
            tiles[cornerPawnRow * level.width + startX + 9] = new MainTile("pawn", playerNum, false, direction);
        }

        // Initialize board for classic 1v1 mode
        gameState.initClassic1v1Board = function () {
            var tiles = [];
            for (var i = 0; i < level.width * level.height; i++) {
                tiles.push(new EmptyTile());
            }
            // Player 1 (white) back rank on the bottom edge, facing up
            initClassicPlayer(tiles, level.height - 1, 1, 'up');
            // Player 2 (black) back rank on the top edge, facing down
            initClassicPlayer(tiles, 0, 2, 'down');
            return tiles;
        };

        // Apply a move that came from the network (or a replay). Returns false if it is illegal here.
        gameState.applyRemoteMove = function (from, to, instant) {
            var start = gameState.board.getTile(from[0], from[1]);
            var end = gameState.board.getTile(to[0], to[1]);
            if (!start || !end || start.playerNum != gameState.players_turn) return false;
            var legal = _.any(start.getAllowedMoves(), function (m) {
                return m.yPos == to[0] && m.xPos == to[1];
            });
            if (!legal) return false;
            gameState.unselectAll();
            gameState.currentSelected = start;
            gameState.applyingRemote = true;
            gameState.instant = !!instant;
            try {
                (end.oldClick || end.click)();
            } finally {
                gameState.applyingRemote = false;
                gameState.instant = false;
            }
            return true;
        };

        gameState.currentSelected = null;
        gameState.unselectAll = function () {
            if (!gameState.currentSelected) {
                return;
            }
            gameState.currentSelected.selected = false;
            gameState.currentSelected.reRender();
            gameState.currentSelected = null;
        };

        gameState.moveFromTo = function (startTile, endTile) {

        };

        var EmptyTile = function () {
            var self = this;
            self.canPassThrough = true;

            self.click = function () {
                if (!gameState.currentSelected) {
                    return;
                }
                var moves = gameState.currentSelected.getAllowedMoves();
                var isValidMove = _.any(moves, function (move) {
                    return move.yPos == self.yPos && move.xPos == self.xPos;
                });
                if (isValidMove) {
                    if (gameState.animating) return;
                    var start = gameState.currentSelected;
                    if (level.online && !gameState.applyingRemote) {
                        level.online.sendMove([start.yPos, start.xPos], [self.yPos, self.xPos]);
                    }
                    if (gameState.instant) {
                        gameState.endHandler.turnEnd(start, self);
                        return;
                    }
                    var path = gameState.board.getPathFromTo(start, self, true);
                    if (path) {
                        //shorter=faster
                        // keep long slides snappy: ~280ms total, at most 120ms per square
                        var animationTime = Math.min(120, 280 / Math.max(1, path.length - 1));
                        gameState.animating = true;
                        gameState.board.animateTileAlongPath(start, path, animationTime, function () {
                            gameState.animating = false;
                            gameState.endHandler.turnEnd(start, self);
                        });
                    }
                }
            };

            self.render = function () {
                return '<div class="btn btn-lg btn-link"></div>';
            };
        };

        var MainTile = function (type, playerNum, halfgrown, direction) {
            var self = new EmptyTile();
            if (typeof halfgrown == 'undefined') {
                halfgrown = false;
            }
            self.direction = direction || 'up';

            self.canPassThrough = true;

            self.setHalfgrown = function (halfgrown) {
                self.halfgrown = halfgrown;
                if (!self.halfgrown) {
                    self.oldClick = self.click;
                    self.click = function () {
                        var canClick = (self.playerNum == gameState.players_turn) && !gameState.animating &&
                            !gameState.over && (!level.online || level.online.seat == gameState.players_turn);
                        if (!canClick) {
                            return self.oldClick();
                        }
                        function clearHighlighting() {
                            $.each(gameState.board.tiles, function (i, tile) {
                                tile.getRenderedCell().removeClass('ws-cell-highlight');
                            })
                        }

                        if (!self.selected) {
                            gameState.unselectAll();
                            self.selected = true;
                            gameState.currentSelected = self;

                            clearHighlighting();
                            var allowedMoves = gameState.currentSelected.getAllowedMoves();
                            $.each(allowedMoves, function (i, move) {
                                move.getRenderedCell().addClass('ws-cell-highlight');
                            })
                        }
                        else {
                            gameState.currentSelected = null;
                            self.selected = false;
                            clearHighlighting();
                        }
                        self.reRender();
                    };
                }
                else {
                    if (self.oldClick) {
                        self.click = self.oldClick;
                    }
                }
            };

            self.setHalfgrown(halfgrown);


            self.type = type;
            self.points = 0;
            self.playerNum = playerNum;
            self.timesMoved = 0;

            self.selected = false;

            self.getAllowedMoves = function (currentPlayer) {
                if (typeof currentPlayer == 'undefined') {
                    currentPlayer = gameState.players_turn;
                }
                function validateMoves(positions) {
                    return _.map(_.filter(positions, function (position) {
                        return gameState.board.isInBoard(position[0], position[1]) &&
                            gameState.board.getTile(position[0], position[1]).playerNum != currentPlayer;
                    }), function (move) {
                        return gameState.board.getTile(move[0], move[1]);
                    });
                }

                function addDiag(y, x) {
                    if (gameState.board.isInBoard(y, x) &&
                        gameState.board.getTile(y, x).playerNum &&
                        gameState.board.getTile(y, x).playerNum != currentPlayer) {
                        allowedMoves.push([y, x])
                    }
                }

                var allowedMoves = [];
                if (self.type == "king") {
                    allowedMoves = [
                        [self.yPos + 1, self.xPos],
                        [self.yPos, self.xPos + 1],
                        [self.yPos - 1, self.xPos],
                        [self.yPos, self.xPos - 1],
                        [self.yPos + 1, self.xPos + 1],
                        [self.yPos - 1, self.xPos + 1],
                        [self.yPos + 1, self.xPos - 1],
                        [self.yPos - 1, self.xPos - 1]
                    ];
                }
                if (self.type == "pawn") {
                    var dirMoves = {
                        up:    {forward: [-1, 0], left: [0, -1], right: [0, 1], diagL: [-1, -1], diagR: [-1, 1]},
                        down:  {forward: [1, 0],  left: [0, 1],  right: [0, -1], diagL: [1, 1],   diagR: [1, -1]},
                        left:  {forward: [0, -1], left: [1, 0],  right: [-1, 0], diagL: [1, -1],  diagR: [-1, -1]},
                        right: {forward: [0, 1],  left: [-1, 0], right: [1, 0],  diagL: [-1, 1],  diagR: [1, 1]}
                    };
                    var moves = dirMoves[self.direction];
                    var normalMoves = [
                        [self.yPos + moves.forward[0], self.xPos + moves.forward[1]],
                        [self.yPos + moves.left[0], self.xPos + moves.left[1]],
                        [self.yPos + moves.right[0], self.xPos + moves.right[1]]
                    ];
                    if (self.timesMoved == 0) {
                        var blockingTile = gameState.board.getTile(self.yPos + moves.forward[0], self.xPos + moves.forward[1]);
                        if (blockingTile && !blockingTile.playerNum) {
                            normalMoves.push([self.yPos + moves.forward[0] * 2, self.xPos + moves.forward[1] * 2]);
                        }
                    }
                    for (var i = 0; i < normalMoves.length; i++) {
                        var postition = normalMoves[i];
                        var targetTile = gameState.board.getTile(postition[0], postition[1]);
                        if (!targetTile || !targetTile.playerNum) {
                            allowedMoves.push(postition);
                        }
                    }
                    addDiag(self.yPos + moves.diagL[0], self.xPos + moves.diagL[1]);
                    addDiag(self.yPos + moves.diagR[0], self.xPos + moves.diagR[1]);
                }
                if (self.type == "horse") {
                    allowedMoves = [
                        [self.yPos + 2, self.xPos + 1],
                        [self.yPos + 2, self.xPos - 1],
                        [self.yPos - 2, self.xPos + 1],
                        [self.yPos - 2, self.xPos - 1],
                        [self.yPos + 1, self.xPos + 2],
                        [self.yPos + 1, self.xPos - 2],
                        [self.yPos - 1, self.xPos + 2],
                        [self.yPos - 1, self.xPos - 2]
                    ];
                }
                if (self.type == "bishop" || self.type == "queen") {
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos + i, self.xPos + i];
                        if (gameState.board.getTile(move[0], move[1]) &&
                            gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos - i, self.xPos + i];
                        if (gameState.board.getTile(move[0], move[1]) &&
                            gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos + i, self.xPos - i];
                        if (gameState.board.getTile(move[0], move[1]) &&
                            gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos - i, self.xPos - i];
                        if (gameState.board.getTile(move[0], move[1]) &&
                            gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                }
                if (self.type == "castle" || self.type == "queen") {
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos + i, self.xPos];
                        if (gameState.board.getTile(move[0], move[1]) &&
                            gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos - i, self.xPos];
                        if (gameState.board.getTile(move[0], move[1]) &&
                            gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos, self.xPos + i];
                        if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                    for (var i = 1; i < 8; i++) {
                        var move = [self.yPos, self.xPos - i];
                        if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum &&
                            gameState.board.getTile(move[0], move[1]).playerNum != currentPlayer) {
                            allowedMoves.push(move);
                            break;
                        }
                        else if (gameState.board.getTile(move[0], move[1]) && gameState.board.getTile(move[0], move[1]).playerNum) {
                            break;
                        }
                        else {
                            allowedMoves.push(move);
                        }
                    }
                }
                return validateMoves(allowedMoves);

            };

            self.render = function () {
                var selectedClass = '';
                if (self.selected) {
                    selectedClass = ' chess-piece--selected';
                }
                var pieceText = fixtures.pieces[self.type];
                var rotateStyle = '';
                if (self.type == 'pawn') {
                    var rotations = {up: 0, right: 90, down: 180, left: 270};
                    rotateStyle = ' style="transform: rotate(' + rotations[self.direction] + 'deg); transition: transform 0.3s ease"';
                }
                return '<button type="button" class="chess-piece chess-piece--' + self.type + ' chess-piece--player-' + self.playerNum + selectedClass + '"' + rotateStyle + '>' + pieceText +
                    '</button>';
            };
            return self;
        };

        gameState.EndHandler = function () {
            var endSelf = {};
            endSelf.moves = level.moves;
            endSelf.render = function (target) {
                endSelf.$target = $(target);
                if (level.moves) {
                    endSelf.$target.html('<p>Moves: ' + endSelf.moves + '</p>');
                }
                else {
                    endSelf.$target.html('<p>Time: <span class="gameon-clock"></span></p>');
                }
            };
            endSelf.setMoves = function (moves) {
                endSelf.moves = moves;
                if (moves <= 0) {
                    //todo settimeout so they can watch successanimation
                    endSelf.gameOver();
                    return;
                }
                endSelf.render(endSelf.$target);
            };

            endSelf.addToScore = function (score) {
            };

            endSelf.turnEnd = function (startTile, endTile) {
                var startPlayerNum = startTile.playerNum;
                var endPlayerNum = endTile.playerNum;

                if (startTile.type == "pawn") {
                    var dy = endTile.yPos - startTile.yPos;
                    var dx = endTile.xPos - startTile.xPos;
                    var dirMoves = {
                        up:    {forward: [-1, 0], left: [0, -1], right: [0, 1]},
                        down:  {forward: [1, 0],  left: [0, 1],  right: [0, -1]},
                        left:  {forward: [0, -1], left: [1, 0],  right: [-1, 0]},
                        right: {forward: [0, 1],  left: [-1, 0], right: [1, 0]}
                    };
                    var rotateLeft = {up: 'left', left: 'down', down: 'right', right: 'up'};
                    var rotateRight = {up: 'right', right: 'down', down: 'left', left: 'up'};
                    var moves = dirMoves[startTile.direction];
                    if (Math.sign(dy) == moves.left[0] && Math.sign(dx) == moves.left[1]) {
                        startTile.direction = rotateLeft[startTile.direction];
                    } else if (Math.sign(dy) == moves.right[0] && Math.sign(dx) == moves.right[1]) {
                        startTile.direction = rotateRight[startTile.direction];
                    }
                }

                if (endTile.type == "king") {
                    //todo kingowned popup
                    var conqueror = self.playerNumToColorName[startPlayerNum];
                    var defeatedPlayer = self.playerNumToColorName[endPlayerNum];
                    var message = conqueror + " has taken " + defeatedPlayer + " and gained all their pieces!!!";
                    evutils.setModal('<h2>' + message + '</h2>');
                    evutils.showAds();

                    for (var i = 0; i < gameState.board.tiles.length; i++) {
                        var tile = gameState.board.tiles[i];
                        if (tile.playerNum == endPlayerNum) {
                            tile.playerNum = startPlayerNum;
                        }
                    }
                }
                //figure out if endtile should be removed(ifpiece is taken)
                gameState.board.setTile(endTile.yPos, endTile.xPos, new EmptyTile());
                startTile.timesMoved++;
                gameState.moveCount = (gameState.moveCount || 0) + 1;

                gameState.board.swapTiles(startTile, endTile);

                endSelf.nextTurn();

                gameState.board.render();
            };

            endSelf.piecesByPlayer = function () {
                var counts = {};
                for (var i = 0; i < gameState.board.tiles.length; i++) {
                    var t = gameState.board.tiles[i];
                    if (t.playerNum) counts[t.playerNum] = (counts[t.playerNum] || 0) + 1;
                }
                return counts;
            };

            endSelf.nextTurn = function () {
                if (gameState.over) return;
                var counts = endSelf.piecesByPlayer();
                var alive = [], humanAlive = false;
                for (var p = 1; p <= level.num_players; p++) {
                    if (counts[p]) {
                        alive.push(p);
                        if (gameState.isHuman(p)) humanAlive = true;
                    }
                }
                if (alive.length <= 1 || !humanAlive) {
                    endSelf.finish(alive);
                    return;
                }
                // advance to the next army that still has pieces
                for (var k = 0; k < level.num_players; k++) {
                    gameState.players_turn = gameState.players_turn % level.num_players + 1;
                    if (counts[gameState.players_turn]) break;
                }
                gameState.updateHud();
                if (!gameState.isHuman(gameState.players_turn)) {
                    if (!gameState.uiBlocked) {
                        gameState.uiBlocked = true;
                        gameon.blockUI('<i class="fa fa-spinner fa-spin"></i>');
                    }
                    // let the HUD paint before the (synchronous) AI search starts
                    setTimeout(function () {
                        if (!gameState.over) gameState.aiHandler.makeAiMove();
                    }, 30);
                }
                else {
                    gameState.uiBlocked = false;
                    gameon.unblockUI();
                }
            };

            // Game over: one army left, or every human army has been conquered.
            endSelf.finish = function (alive) {
                gameState.over = true;
                gameState.uiBlocked = false;
                gameon.unblockUI();
                var winner = alive.length === 1 ? alive[0] : null;
                var humanWon = winner && gameState.isHuman(winner);
                var winnerName = winner ? capitalize(self.playerNumToColorName[winner]) : '';
                var title, body;
                if (level.online && level.online.seat) {
                    var iWon = winner === level.online.seat;
                    title = iWon ? 'Victory!' : 'You were conquered';
                    body = iWon ? 'You took ' + capitalize(self.playerNumToColorName[3 - winner]) + "'s king." :
                        winnerName + ' took your king. Rematch?';
                    humanWon = iWon;
                    level.online.send({t: 'over'});
                } else if (level.num_human_players > 1) {
                    title = winner ? winnerName + ' wins!' : 'Game over';
                    body = winner ? winnerName + ' conquered every other army.' : 'Every human army has been conquered.';
                } else if (humanWon) {
                    title = 'Victory!';
                    body = 'You conquered every army on the board in ' + (gameState.moveCount || 0) + ' moves.';
                } else {
                    title = 'You were conquered';
                    body = (winner ? winnerName + ' took the board.' : 'The computer armies took your king.') + ' Try again?';
                }
                if (!gameState.thDone) {
                    gameState.thDone = true;
                    thGame('game_completed', level, {winner: winner ? self.playerNumToColorName[winner] : null, won: !!humanWon, moves: gameState.moveCount || 0});
                }
                gameState.$html.find('.mm-hud__text').text(title);
                evutils.setModal('<div class="mm-gameover"><h2>' + title + '</h2><p>' + body + '</p>' +
                    '<button type="button" class="btn btn-success btn-lg mm-again-btn">Play again</button> ' +
                    '<a class="btn btn-default btn-lg" href="/" data-dismiss="modal">Main menu</a></div>');
            };

            endSelf.gameOver = function () {

                gameState.destruct();
                APP.doneLevel(level);
                if (typeof GAMESAPI === 'object') {
                    GAMESAPI.postScore(gameState.starBar.getScore(), function () {
                    }, function () {
                    });
                    GAMESAPI.endGameSession(
                        function (response) {
                            // success callback.  response.statusCode == 200
                        },
                        function (response) {
                            // error handler callback.  response.statusCode != 200
                        }
                    );
                }
            };

            return endSelf;
        };
        gameState.MainTile = MainTile;
        gameState.EmptyTile = EmptyTile;

        gameState.AIHandler = function () {
            var AISelf = {};
            //hatred based on distance/total scores todo recalculate
            // full hate = numplayers-1, no hate = 0
            AISelf.hatredMatrix = {
                1: {
                    2: 1.1,
                    3: 1,
                    4: 1,
                    5: 1,
                    6: 1
                },
                2: {
                    1: 1.1,
                    3: 1.1,
                    4: 1.1,
                    5: 0.9,
                    6: 0.9
                },
                3: {
                    1: 1,
                    2: 1,
                    4: 1,
                    5: 1,
                    6: 1
                },
                4: {
                    1: 0.9,
                    2: 1,
                    3: 1.1,
                    5: 1.1,
                    6: 0.9
                },
                5: {
                    1: 0.9,
                    2: 1,
                    3: 1.1,
                    4: 1.1,
                    6: 0.9
                },
                6: {
                    1: 0.9,
                    2: 0.9,
                    3: 1,
                    4: 1.1,
                    5: 1.1
                }
            };

            AISelf.boardScore = 0;
            AISelf.scoreBoard = function () {
                var MOBILITY_FACTOR = 0.01;
                var PROTECTION_FACTOR = 0.01;
                //todo reduce attack surface factor based on multiples
                var ATTACK_SURFACE_FACTOR = 0.01;
                var DANGER_FACTOR = ATTACK_SURFACE_FACTOR * (level.num_players - 1);
                var HANGING_FACTOR = 0.9;
                var playersPower = {
                    1: 0,
                    2: 0,
                    3: 0,
                    4: 0,
                    5: 0,
                    6: 0
                };
                var playersMobility = {
                    1: 0,
                    2: 0,
                    3: 0,
                    4: 0,
                    5: 0,
                    6: 0
                };
                var playersProtection = {
                    1: 0,
                    2: 0,
                    3: 0,
                    4: 0,
                    5: 0,
                    6: 0
                };
                var playersAttackingSurface = {
                    1: 0,
                    2: 0,
                    3: 0,
                    4: 0,
                    5: 0,
                    6: 0
                };
                var playersDirectDanger = {
                    1: 0,
                    2: 0,
                    3: 0,
                    4: 0,
                    5: 0,
                    6: 0
                };

                var tilesToTilesTheyCanTake = {};
                var tilesToTilesWhichCanTakeThem = {};
                var tilesToOwnTilesTheyCanTake = {};
                var tilesToOwnTilesWhichCanTakeThem = {};

                // per target square: cheapest enemy attacker of the side to move, and whether it is defended
                var me = gameState.players_turn;
                var cheapestAttacker = {}, defended = {};

                for (var tileNum = 0; tileNum < gameState.board.tiles.length; tileNum++) {
                    var currentTile = gameState.board.tiles[tileNum];
                    if (currentTile.playerNum) {
                        playersPower[currentTile.playerNum] += fixtures.piecesPower[currentTile.type];

                        //include take yourself moves!
                        var allowedMoves = currentTile.getAllowedMoves(-1);

                        playersMobility[currentTile.playerNum] += allowedMoves.length * MOBILITY_FACTOR;
                        for (var i = 0; i < allowedMoves.length; i++) {
                            var move = allowedMoves[i];
                            if (move.playerNum == me) {
                                var key = move.yPos * level.width + move.xPos;
                                if (currentTile.playerNum == me) {
                                    defended[key] = true;
                                } else {
                                    var av = fixtures.piecesPower[currentTile.type];
                                    if (!(key in cheapestAttacker) || av < cheapestAttacker[key]) cheapestAttacker[key] = av;
                                }
                            }
                            if (move.playerNum) {
                                if (move.playerNum == currentTile.playerNum) {
                                    playersProtection[currentTile.playerNum] += 1 / fixtures.piecesPower[move.type] * PROTECTION_FACTOR;
                                    if ($.isArray(tilesToOwnTilesWhichCanTakeThem[move])) {
                                        tilesToOwnTilesWhichCanTakeThem[move].push(currentTile);
                                    }
                                    else {
                                        tilesToOwnTilesWhichCanTakeThem[move] = [currentTile];
                                    }
                                    if ($.isArray(tilesToOwnTilesTheyCanTake[move])) {
                                        tilesToOwnTilesTheyCanTake[move].push(currentTile);
                                    }
                                    else {
                                        tilesToOwnTilesTheyCanTake[move] = [currentTile];
                                    }
                                }
                                else {
                                    playersAttackingSurface[currentTile.playerNum] += fixtures.piecesPower[move.type] * ATTACK_SURFACE_FACTOR;
                                    playersDirectDanger[move.playerNum] -= fixtures.piecesPower[move.type] * DANGER_FACTOR;
                                    if ($.isArray(tilesToTilesTheyCanTake[currentTile])) {
                                        tilesToTilesTheyCanTake[currentTile].push(move);
                                    }
                                    else {
                                        tilesToTilesTheyCanTake[currentTile] = [move];
                                    }
                                    if ($.isArray(tilesToTilesWhichCanTakeThem[move])) {
                                        tilesToTilesWhichCanTakeThem[move].push(currentTile);
                                    }
                                    else {
                                        tilesToTilesWhichCanTakeThem[move] = [currentTile];
                                    }
                                }
                            }
                        }
                    }
                }

                var boardsScore = 0;

                function changeScore(changer) {
                    for (var playerNum = 1; playerNum <= level.num_players; playerNum++) {
                        if (playerNum == gameState.players_turn) {
                            boardsScore += changer[playerNum];
                        }
                        else {
                            boardsScore -= changer[playerNum] / (level.num_players - 1) *
                                AISelf.hatredMatrix[gameState.players_turn][playerNum];
                        }
                    }
                }

                changeScore(playersPower);
                changeScore(playersMobility);

                changeScore(playersAttackingSurface);
                changeScore(playersProtection);
                changeScore(playersDirectDanger);

                // Static exchange estimate: an opponent will grab our worst-hanging piece next.
                // Undefended -> lose it; defended -> lose the difference if the attacker is cheaper.
                var worstLoss = 0;
                for (var sq in cheapestAttacker) {
                    var t = gameState.board.tiles[sq];
                    if (!t || t.playerNum != me) continue;
                    var value = fixtures.piecesPower[t.type];
                    var loss = defended[sq] ? Math.max(0, value - cheapestAttacker[sq]) : value;
                    if (loss > worstLoss) worstLoss = loss;
                }
                boardsScore -= worstLoss * HANGING_FACTOR;

                return boardsScore;
            };

            AISelf.scoreMove = function (startTile, endTile) {

                //simulate move
                var oldEndTilePos = [endTile.yPos, endTile.xPos];
                var oldStartTilePos = [startTile.yPos, startTile.xPos];
                startTile.timesMoved++;

                gameState.board.setTile(oldEndTilePos, new EmptyTile());
                gameState.board.swapTiles(oldStartTilePos, oldEndTilePos);

                var boardScore = AISelf.scoreBoard();

                //rollback board state
                gameState.board.swapTiles(oldStartTilePos, oldEndTilePos);
                gameState.board.setTile(oldEndTilePos, endTile);//alters the endtile
                startTile.timesMoved--;

                return boardScore;
            };

            AISelf.findMaxScoreMove = function () {
                var totalNumMovesFound = 0;

                var maxScore = -Infinity;
                var maxScoreMove = [null, null];

                for (var y = 0; y < level.height; y++) {
                    for (var x = 0; x < level.width; x++) {
                        var currentTile = gameState.board.getTile(y, x);
                        if (currentTile.playerNum == gameState.players_turn) {
                            var allowedMoves = currentTile.getAllowedMoves();
                            totalNumMovesFound += allowedMoves.length;
                            for (var j = 0; j < allowedMoves.length; j++) {
                                var move = allowedMoves[j];
                                var currentScore = AISelf.scoreMove(currentTile, move);
                                if (currentScore > maxScore) {
                                    maxScoreMove = [currentTile, move];
                                    maxScore = currentScore;
                                }
                            }
                        }
                    }
                }
                return maxScoreMove;
            };


            AISelf.makeAiMove = function () {

                var maxScoreMove = AISelf.findMaxScoreMove();

                if (!maxScoreMove[0]) {
                    //no moves! TODO destroy player which can't move?
                    //todo if all turns dont work then gameover
                    gameState.endHandler.nextTurn();
//                    gameState.endHandler.gameOver();
                    return;
                }

                //update view
                maxScoreMove[0].click();
                setTimeout(function () {
                    //move there
                    maxScoreMove[1].click();
                    //gameState.unselectAll();
                }, 320);
            };


            return AISelf;
        };

        gameState.level = level;

        gameState.render = function (target) {
            gameState.$target = $(target);
            gameState.$target.html(gameState.$html);
            if (window.BoardZoom) {
                BoardZoom.attach(gameState.$html.find('.gameon-board'));
            }
        };

        construct();
        return gameState;
    };
    return self;
})();

$(document).on('click', '.mm-again-btn', function () {
    if (APP.game && APP.game.level && APP.game.level.online) {
        APP.game.level.online.send({t: 'rematch'});
        $(this).prop('disabled', true).text('Waiting for opponent\u2026');
        return;
    }
    evutils.hideModal();
    if (APP.game) APP.game.destruct();
    Backbone.history.loadUrl(Backbone.history.fragment);
});
