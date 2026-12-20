(function () {
    "use strict";
    window.APP = window.APP || {Routers: {}, Collections: {}, Models: {}, Views: {}};

    APP.Views['/'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/start.jinja2'));

            return this;
        }
    });
    function LevelView(numPlayers) {
        return Backbone.View.extend({
            initialize: function (options) {
            },

            render: function () {
                var self = this;

                var level = {
                    "height": 12 * 3,
                    "width": 12 * 2,
                    "num_players": 6,
                    "num_human_players": numPlayers
                };

                APP.game = new mmochess.Game(level);
                APP.game.render(self.$el);

                return self;
            }
        });
    }

    var onePlayerLevel = LevelView(1);
    APP.Views['/play'] = onePlayerLevel;

    // Classic 1v1 mode - standard chess layout on bigger board with flanking pawns
    APP.Views['/classic1v1'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            var self = this;

            var level = {
                "height": 14,
                "width": 16,
                "num_players": 2,
                "num_human_players": 2,
                "mode": "classic1v1"
            };

            APP.game = new mmochess.Game(level);
            APP.game.render(self.$el);

            return self;
        }
    });

    // Classic 1v1 vs AI mode
    APP.Views['/classic1v1/ai'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            var self = this;

            var level = {
                "height": 14,
                "width": 16,
                "num_players": 2,
                "num_human_players": 1,
                "mode": "classic1v1"
            };

            APP.game = new mmochess.Game(level);
            APP.game.render(self.$el);

            return self;
        }
    });


    // /online: create a private room, then jump to /online/<code>
    APP.Views['/online'] = Backbone.View.extend({
        render: function () {
            var self = this;
            self.$el.html('<div class="mm-online-create"><h2>Creating your game room\u2026</h2></div>');
            $.ajax({url: '/api/rooms?mode=classic1v1', type: 'POST', dataType: 'json'}).done(function (r) {
                APP.router.navigate('online/' + r.code, {trigger: true, replace: true});
            }).fail(function () {
                self.$el.html('<div class="mm-online-create"><h2>Could not create a room</h2>' +
                    '<p>Check your connection and <a href="/online">try again</a>.</p></div>');
            });
            return self;
        }
    });

    APP.Views['/online/room'] = Backbone.View.extend({
        initialize: function (options) {
            this.code = String(options.args[0] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        },

        render: function () {
            var self = this;
            self.$el.html(evutils.render('online.jinja2', {code: self.code, link: location.origin + '/online/' + self.code}));
            self.$panel = self.$el.find('.mm-online');
            self.$board = self.$el.find('.mm-online-board');
            self.session = new OnlineSession(self.code, {
                state: function (msg, session) { self.newGame(msg.moves, session); },
                move: function (msg) { self.remoteMove(msg); },
                status: function () { self.updatePanel(); },
                rematchRequested: function (seat, session) {
                    if (seat !== session.seat) self.$panel.find('.mm-online__status').text('Opponent wants a rematch!');
                }
            });
            self.$el.on('click', '.mm-online__copy', function () { self.copyLink(); });
            self.$el.on('click', '.mm-online__share', function () {
                navigator.share({title: 'Big Multiplayer Chess', text: 'Play chess with me:', url: self.link()}).catch(function () {});
            });
            if (!navigator.share) self.$el.find('.mm-online__share').hide();
            return self;
        },

        link: function () { return location.origin + '/online/' + this.code; },

        copyLink: function () {
            var self = this, u = self.link();
            var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(u) : Promise.reject();
            p.then(function () {
                self.$el.find('.mm-online__copy').text('Copied!');
                setTimeout(function () { self.$el.find('.mm-online__copy').text('Copy link'); }, 2000);
            }, function () { window.prompt('Copy this link', u); });
        },

        newGame: function (moves, session) {
            var self = this;
            if (APP.game) APP.game.destruct();
            evutils.hideModal();
            var level = {height: 14, width: 16, num_players: 2, num_human_players: 2, mode: 'classic1v1', online: session};
            APP.game = self.game = new mmochess.Game(level);
            self.game.render(self.$board);
            self.$board.toggleClass('mm-online-board--flipped', session.seat === 2);
            for (var i = 0; i < moves.length; i++) {
                if (!self.game.applyRemoteMove(moves[i].from, moves[i].to, true)) break;
            }
            self.game.updateHud();
            self.updatePanel();
        },

        remoteMove: function (msg) {
            var self = this;
            if (!self.game) return;
            if (self.game.animating) {
                return setTimeout(function () { self.remoteMove(msg); }, 60);
            }
            if (!self.game.applyRemoteMove(msg.from, msg.to, false)) {
                self.session.send({t: 'hello'});   // desync: ask the server for the full log
            }
        },

        updatePanel: function () {
            var s = this.session;
            if (!s || !this.$panel) return;
            var waiting = s.seat && !s.opponentOnline();
            var st;
            if (s.state === 'not_found') st = 'This game room has expired. <a href="/online">Start a new one</a>.';
            else if (s.state === 'replaced') st = 'This game is open in another tab.';
            else if (s.state === 'reconnecting' || s.state === 'connecting') st = 'Connecting\u2026';
            else if (!s.seat) st = 'This room is full \u2014 you are watching.';
            else if (waiting && s.applied === 0) st = 'Waiting for your friend to open the link\u2026';
            else if (waiting) st = 'Opponent disconnected \u2014 waiting for them to come back\u2026';
            else st = 'Opponent connected' + (s.latency != null ? ' \u00b7 ' + s.latency + ' ms' : '');
            this.$panel.toggleClass('mm-online--waiting', !!(waiting && s.applied === 0 && s.state === 'open'));
            this.$panel.find('.mm-online__status').html(st);
        },

        onClose: function () {
            if (this.session) this.session.close();
        }
    });

    APP.Views['/done-level'] = Backbone.View.extend({
        initialize: function (options) {
            this.level = options.args[0];
        },

        render: function () {

        }

    });

    APP.Views['/versus'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/versus.jinja2'));
            return this;
        }
    });

    APP.Views['/versus/1player'] = onePlayerLevel;

    APP.Views['/versus/2player'] = LevelView(2);
    APP.Views['/versus/3player'] = LevelView(3);
    APP.Views['/versus/4player'] = LevelView(4);
    APP.Views['/versus/5player'] = LevelView(5);
    APP.Views['/versus/6player'] = LevelView(6);


    APP.Views['/contact'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('contact.jinja2'));
            return this;
        }
    });

    APP.Views['/about'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/about.jinja2'));
            return this;
        }
    });
    APP.Views['/terms'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/terms.jinja2'));
            return this;
        }
    });
    APP.Views['/privacy'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/privacy.jinja2'));
            return this;
        }
    });


    APP.Views.Header = Backbone.View.extend({
        initialize: function (options) {
            this.path = options.path;
        },

        render: function () {
            var self = this;
            gameon.getUser(function (user) {
                self.$el.html(evutils.render('header.jinja2', {'path': self.path, 'user': user}));
            });

            return self;
        }
    });

    APP.Views.Footer = Backbone.View.extend({
        initialize: function (options) {
            this.path = options.path;
        },

        render: function () {
            this.$el.html(evutils.render('footer.jinja2', {'path': this.path}));
            return this;
        }
    });

}());
