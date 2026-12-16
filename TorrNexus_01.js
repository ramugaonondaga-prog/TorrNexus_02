(function () {
    'use strict';

    function startPlugin() {
        window.plugin_send_to_player_ready = true;

        // Вспомогательная функция получения адреса TorrServer из настроек Lampa
        function getTorrServerUrl() {
            var url = Lampa.Storage.field('torrserver_url');
            var use_two = Lampa.Storage.field('torrserver_use_link') === 'two';
            if (use_two && Lampa.Storage.field('torrserver_url_two')) {
                url = Lampa.Storage.field('torrserver_url_two');
            }
            if (!url) return '';
            if (url.indexOf('http') !== 0) url = 'http://' + url;
            return url.replace(/\/+$/, '');
        }

        // Формирование заголовков (если в TorrServer включена авторизация)
        function getAuthHeaders() {
            var headers = { 'Content-Type': 'application/json' };
            if (Lampa.Storage.field('torrserver_auth')) {
                var login = Lampa.Storage.field('torrserver_login') || '';
                var pass = Lampa.Storage.field('torrserver_password') || '';
                headers['Authorization'] = 'Basic ' + btoa(login + ':' + pass);
            }
            return headers;
        }

        // Отправка временного magnet в TorrServer и запуск плейлиста в плеере
        function sendMagnetAndPlay(element) {
            var tsUrl = getTorrServerUrl();
            if (!tsUrl) {
                Lampa.Noty.show('Не указан адрес TorrServer в настройках Lampa');
                return;
            }

            var magnet = element.MagnetUri || element.Link || element.magnet;
            if (!magnet) {
                Lampa.Noty.show('У этой раздачи не найдена magnet-ссылка');
                return;
            }

            Lampa.Noty.show('Отправка временного magnet в TorrServer...');

            var payload = {
                action: 'add',
                link: magnet,
                title: element.Title || 'Lampa Temp Stream',
                poster: element.Poster || '',
                save_to_db: false // Временное добавление (без сохранения в базу TorrServer)
            };

            $.ajax({
                url: tsUrl + '/torrents',
                type: 'POST',
                data: JSON.stringify(payload),
                headers: getAuthHeaders(),
                timeout: 15000,
                success: function (res) {
                    var data = typeof res === 'string' ? JSON.parse(res) : res;
                    var hash = data.hash;

                    if (!hash) {
                        Lampa.Noty.show('TorrServer не вернул хеш торрента');
                        return;
                    }

                    // Формируем прямую ссылку на M3U-плейлист раздачи
                    var playlistUrl = tsUrl + '/stream/playlist.m3u?link=' + hash + '&m3u';

                    Lampa.Noty.show('Передача плейлиста в плеер...');

                    // Запускаем воспроизведение (Lampa передаст ссылку во внешний или внутренний плеер согласно настройкам)
                    Lampa.Player.play({
                        title: element.Title || 'Плейлист TorrServer',
                        url: playlistUrl
                    });
                },
                error: function (xhr, status) {
                    Lampa.Noty.show('Ошибка подключения к TorrServer (' + status + ')');
                }
            });
        }

        // Подписываемся на формирование контекстного меню в списке торрентов
        Lampa.Listener.follow('torrent', function (e) {
            if (e.type === 'context' && e.params && e.params.menu) {
                e.params.menu.push({
                    title: 'Отправить ссылку на плеер',
                    onSelect: function () {
                        sendMagnetAndPlay(e.element);
                    }
                });
            }
        });
    }

    if (!window.plugin_send_to_player_ready) {
        if (window.appready) startPlugin();
        else {
            Lampa.Listener.follow('app', function (e) {
                if (e.type === 'ready') startPlugin();
            });
        }
    }
})();
