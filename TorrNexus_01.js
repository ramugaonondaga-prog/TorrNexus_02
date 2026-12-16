(function () {
    'use strict';

    var PLUGIN = 'torrent_playlist';

    function startPlugin() {
        window[PLUGIN + '_ready'] = true;

        function add() {
            // Настройка: адрес TorrServer (Настройки -> Торрсервер)
            if (Lampa.SettingsApi) {
                Lampa.SettingsApi.addParam({
                    component: 'torrserver',
                    param: {
                        name: PLUGIN + '_host',
                        type: 'input',
                        value: Lampa.Storage.get(PLUGIN + '_host', ''),
                        default: ''
                    },
                    field: {
                        name: 'TorrServer для плейлиста',
                        description: 'Например http://192.168.1.50:8090'
                    },
                    onChange: function (value) {
                        Lampa.Storage.set(PLUGIN + '_host', value);
                    }
                });
            }
            wrapPlayer();
        }

        if (window.appready) add();
        else Lampa.Listener.follow('app', function (e) {
            if (e.type == 'ready') add();
        });
    }

    /* ---------- утилиты ---------- */

    function host() {
        var h = Lampa.Storage.get(PLUGIN + '_host', '');
        if (!h) h = Lampa.Storage.get('torrserver', '') || '';
        return String(h).replace(/\/+$/, '');
    }

    // распознаём ссылку на файл торрента (оба формата TorrServer)
    function parseTorrentUrl(url) {
        if (!url || url.indexOf(host()) !== 0) return null;
        var m = url.match(/[?&](?:link|hash)=([0-9a-fA-F]{32,64})/);
        var hash = m ? m[1].toLowerCase() : null;
        if (!hash) {
            m = url.match(/\/(?:film|serial)\/([0-9a-fA-F]{32,64})/);
            hash = m ? m[1].toLowerCase() : null;
        }
        if (!hash) return null;

        m = url.match(/[?&]index=(\d+)/) || url.match(/\/(?:film|serial)\/[0-9a-fA-F]{32,64}\/(\d+)\//);
        var index = m ? parseInt(m[1]) : null;

        return { hash: hash, index: index };
    }

    function getTorrentInfo(hash, cb, fail) {
        Lampa.Request.get(host() + '/torrents?hash=' + hash, cb, fail);
    }

    function buildPlaylist(hash, data) {
        var h = host();
        return (data.file_stats || [])
            .filter(function (f) {
                return /\.(mp4|mkv|avi|ts|webm|mov)$/i.test(f.path);
            })
            .sort(function (a, b) {
                // естественная сортировка: S01E02 не переползёт раньше S01E10
                return a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' });
            })
            .map(function (f) {
                var name = f.path.split(/[\\/]/).pop();
                return {
                    title: name,
                    url: h + '/stream/' + encodeURIComponent(name) +
                         '?link=' + hash + '&index=' + f.id + '&play',
                    quality: (f.length / 1073741824).toFixed(2) + ' ГБ'
                };
            });
    }

    /* ---------- обёртка плеера ---------- */

    var originalPlay = Lampa.Player.play;
    var busy = false;

    function openPlaylist(params) {
        // мгновенно запускаем выбранный файл
        originalPlay(params);

        var info = parseTorrentUrl(params.url || (params.video && params.video.url));
        if (!info) return;

        getTorrentInfo(info.hash, function (data) {
            var items = buildPlaylist(info.hash, data);
            if (items.length < 2) return; // одиночный файл — плейлист не нужен

            // начинаем плейлист с выбранного эпизода
            var start = 0;
            for (var i = 0; i < items.length; i++) {
                if (items[i].url.split('?')[0] === (params.url || '').split('?')[0] || i === info.index) {
                    start = i;
                    break;
                }
            }
            var ordered = items.slice(start).concat(items.slice(0, start));

            if (Lampa.Player.playlist) Lampa.Player.playlist(ordered);
        }, function () { /* файл может быть ещё не добавлен — молча пропускаем */ });
    }

    function wrapPlayer() {
        Lampa.Player.play = function (params) {
            var url = params && (params.url || (params.video && params.video.url));
            if (!busy && parseTorrentUrl(url)) {
                busy = true;
                setTimeout(function () { busy = false; }, 5000);
                openPlaylist(params);
                return;
            }
            originalPlay(params);
        };
    }

    startPlugin();
})();
