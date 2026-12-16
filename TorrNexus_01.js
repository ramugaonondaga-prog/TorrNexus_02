(function () {
    'use strict';

    function startPlugin() {
        if (window.plugin_send_to_player_ready) return;
        window.plugin_send_to_player_ready = true;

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

        function getAuthHeaders() {
            var headers = { 'Content-Type': 'application/json' };
            if (Lampa.Storage.field('torrserver_auth')) {
                var login = Lampa.Storage.field('torrserver_login') || '';
                var pass = Lampa.Storage.field('torrserver_password') || '';
                headers['Authorization'] = 'Basic ' + btoa(login + ':' + pass);
            }
            return headers;
        }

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
                save_to_db: false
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

        // Перехватываем создание карточки торрента, чтобы надежно сохранить её данные
        var origTemplateGet = Lampa.Template.get;
        Lampa.Template.get = function (name, data, plain) {
            var res = origTemplateGet.apply(this, arguments);
            if (name === 'torrent' && data && typeof res !== 'string') {
                res.data('torrent_item_data', data);
            }
            return res;
        };

        // Перехватываем открытие меню Select
        var origSelectShow = Lampa.Select.show;
        Lampa.Select.show = function (params) {
            try {
                if (params && Array.isArray(params.items)) {
                    // Проверяем по тексту пунктов, что это именно меню действий торрента
                    var isTorrentMenu = params.items.some(function (item) {
                        var str = JSON.stringify(item).toLowerCase();
                        return str.indexOf('мои торренты') !== -1 || str.indexOf('пометить') !== -1;
                    });

                    if (isTorrentMenu) {
                        // Берем элемент в фокусе (или под курсором)
                        var focused = $('.torrent-item.focus, .selector.focus, .torrent-item:hover').first();
                        var itemData = focused.data('torrent_item_data') || focused.data('item') || focused.data('json');

                        // Запасной вариант: ищем данные в активном компоненте Lampa
                        if (!itemData) {
                            var active = Lampa.Activity.active();
                            if (active && active.activity && active.activity.component) {
                                var comp = active.activity.component;
                                // Пробуем вытащить массив раздач из компонента
                                var list = comp.torrents || comp.results || comp.items;
                                if (Array.isArray(list)) {
                                    var idx = $('.torrent-item').index(focused);
                                    if (idx >= 0 && list[idx]) itemData = list[idx];
                                }
                            }
                        }

                        var customItem = {
                            title: 'Отправить ссылку на плеер',
                            subtitle: 'Временный magnet в TorrServer → плейлист в плеер',
                            send_to_player_action: true
                        };

                        params.items.unshift(customItem);

                        // Оборачиваем общий обработчик выбора пункта меню
                        var origOnSelect = params.onSelect;
                        params.onSelect = function (selectedItem) {
                            if (selectedItem && selectedItem.send_to_player_action) {
                                Lampa.Select.close();
                                if (itemData) {
                                    sendMagnetAndPlay(itemData);
                                } else {
                                    Lampa.Noty.show('Не удалось определить данные раздачи');
                                }
                                return;
                            }
                            if (typeof origOnSelect === 'function') {
                                origOnSelect.apply(this, arguments);
                            }
                        };
                    }
                }
            } catch (e) {
                console.error('send_to_player error:', e);
            }

            return origSelectShow.apply(this, arguments);
        };
    }

    if (window.appready) startPlugin();
    else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }
})();
