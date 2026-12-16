(function () {
    'use strict';

    function startPlugin() {
        window.plugin_send_to_player_ready = true;

        // Получение адреса TorrServer из настроек Lampa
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

        // Заголовки авторизации для TorrServer
        function getAuthHeaders() {
            var headers = { 'Content-Type': 'application/json' };
            if (Lampa.Storage.field('torrserver_auth')) {
                var login = Lampa.Storage.field('torrserver_login') || '';
                var pass = Lampa.Storage.field('torrserver_password') || '';
                headers['Authorization'] = 'Basic ' + btoa(login + ':' + pass);
            }
            return headers;
        }

        // Отправка временного magnet в TorrServer и запуск M3U-плейлиста
        function sendMagnetAndPlay(element) {
            var tsUrl = getTorrServerUrl();
            if (!tsUrl) {
                Lampa.Noty.show('Не указан адрес TorrServer в настройках Lampa');
                return;
            }

            var magnet = element.MagnetUri || element.Link || element.magnet || element.url;
            if (!magnet) {
                Lampa.Noty.show('У этой раздачи не найдена magnet-ссылка');
                return;
            }

            Lampa.Noty.show('Отправка временного magnet в TorrServer...');

            var payload = {
                action: 'add',
                link: magnet,
                title: element.Title || element.title || 'Lampa Temp Stream',
                poster: element.Poster || element.poster || '',
                save_to_db: false // Временное добавление без сохранения в базу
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

                    // Ссылка на M3U-плейлист (актуально для TorrServer Matrix)
                    var playlistUrl = tsUrl + '/stream/playlist.m3u?link=' + hash + '&m3u';

                    Lampa.Noty.show('Передача плейлиста в плеер...');

                    Lampa.Player.play({
                        title: element.Title || element.title || 'Плейлист TorrServer',
                        url: playlistUrl
                    });
                },
                error: function (xhr, status) {
                    Lampa.Noty.show('Ошибка подключения к TorrServer (' + status + ')');
                }
            });
        }

        // Перехватываем открытие меню "Действие" (Lampa.Select.show)
        var origSelectShow = Lampa.Select.show;
        Lampa.Select.show = function (params) {
            try {
                // Проверяем, что мы в разделе торрентов и открывается меню действий раздачи
                var active = Lampa.Activity.active();
                var isTorrentScreen = active && (active.component === 'torrents' || active.component === 'torrents_view');

                if (isTorrentScreen && params && Array.isArray(params.items)) {
                    // Ищем характерные пункты меню раздачи (например, "Добавить в «Мои торренты»" или "Пометить")
                    var isTorrentActionMenu = params.items.some(function (item) {
                        var t = (item.title || '').toLowerCase();
                        return t.indexOf('мои торренты') !== -1 || t.indexOf('пометить') !== -1;
                    });

                    if (isTorrentActionMenu) {
                        // Получаем данные выделенной в данный момент карточки торрента
                        var focused = $('.torrent-item.focus, .selector.focus').first();
                        var itemData = focused.data('item') || focused.data('json') || focused[0]?.item_data;

                        // Если данные не привязаны к DOM, берем по индексу из активного списка
                        if (!itemData && active.activity && active.activity.render) {
                            var index = focused.index();
                            if (active.torrents && active.torrents[index]) {
                                itemData = active.torrents[index];
                            }
                        }

                        // Добавляем наш пункт в начало списка действий
                        params.items.unshift({
                            title: 'Отправить ссылку на плеер',
                            subtitle: 'Временный magnet в TorrServer → плейлист в плеер',
                            onSelect: function () {
                                if (itemData) {
                                    sendMagnetAndPlay(itemData);
                                } else {
                                    Lampa.Noty.show('Не удалось получить данные раздачи');
                                }
                            }
                        });
                    }
                }
            } catch (err) {
                console.error('Plugin send_to_player error:', err);
            }

            return origSelectShow.apply(this, arguments);
        };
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
