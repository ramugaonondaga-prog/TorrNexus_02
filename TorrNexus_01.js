(function () {
    'use strict';

    var P = 'TorrNexus';

    function torrHost() {
        var h = Lampa.Storage.get('torrserver_use_proxy') && Lampa.Storage.get('torrserver_proxy');
        var url = Lampa.Storage.field('torrserver_url') || Lampa.Storage.get('torrserver_url', '') || '';
        if (!url) url = 'http://localhost:8090';
        return String(url).replace(/\/+$/, '');
    }

    function parseHash(url) {
        var m = (url || '').match(/[?&](?:link|hash)=([0-9a-fA-F]{32,64})/);
        return m ? m[1].toLowerCase() : null;
    }

    function isTorrentUrl(url) {
        return !!url && /\/(stream|download\/file)\//.test(url) && !!parseHash(url);
    }

    function startPlugin() {
        Lampa.Player._origPlay = Lampa.Player.play;

        Lampa.Player.play = function (params) {
            var url = params && (params.url || (params.video && params.video.url));

            if (isTorrentUrl(url)) {
                var hash = parseHash(url);
                var external = Lampa.Storage.field('player') !== 'internal';

                if (external) {
                    // подменяем одиночный файл на плейлист всей раздачи
                    var pl = torrHost() + '/playlist?hash=' + hash + '&fromlast=1';
                    var p2 = Object.assign({}, params);
                    p2.url = pl;
                    if (p2.video) p2.video.url = pl;
                    return Lampa.Player._origPlay.call(this, p2);
                }
            }
            return Lampa.Player._origPlay.apply(this, arguments);
        };
    }

    if (window.appready) startPlugin();
    else Lampa.Listener.follow('app', function (e) {
        if (e.type == 'ready') startPlugin();
    });
})();
