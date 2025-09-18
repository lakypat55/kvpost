let isDropdownOpen = false;
let currentUser = null;

// --- Глобальные переменные для инфинити-скролла ---
let postsStartIndex = 0;
const postsLimit = 25;
let postsLoading = false;
let postsAllLoaded = false;
let postsSortBy = 'newest';

// --- Глобальные переменные для уведомлений ---
let unreadNotificationsCount = 0;
let notificationsMenuVisible = false;
let notificationsRefreshInterval = null;

/**
 * Форматирует время в относительный формат ("9 минут назад")
 * @param {string} utcTimeString - Время в UTC формате "YYYY-MM-DD HH:MM:SS"
 * @returns {string} Относительное время
 */
function formatRelativeTime(utcTimeString) {
    try {
        // Парсим UTC время
        const utcTime = new Date(utcTimeString.replace(' ', 'T') + 'Z');
        const now = new Date();
        const diffMs = now - utcTime;
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);
        const diffWeek = Math.floor(diffDay / 7);
        const diffMonth = Math.floor(diffDay / 30);
        const diffYear = Math.floor(diffDay / 365);

        if (diffSec < 10) {
            return 'только что';
        } else if (diffSec < 60) {
            return `${diffSec} ${pluralize(diffSec, 'секунда', 'секунды', 'секунд')} назад`;
        } else if (diffMin < 60) {
            return `${diffMin} ${pluralize(diffMin, 'минута', 'минуты', 'минут')} назад`;
        } else if (diffHour < 24) {
            return `${diffHour} ${pluralize(diffHour, 'час', 'часа', 'часов')} назад`;
        } else if (diffDay < 7) {
            return `${diffDay} ${pluralize(diffDay, 'день', 'дня', 'дней')} назад`;
        } else if (diffWeek < 5) {
            return `${diffWeek} ${pluralize(diffWeek, 'неделя', 'недели', 'недель')} назад`;
        } else if (diffMonth < 12) {
            return `${diffMonth} ${pluralize(diffMonth, 'месяц', 'месяца', 'месяцев')} назад`;
        } else {
            return `${diffYear} ${pluralize(diffYear, 'год', 'года', 'лет')} назад`;
        }
    } catch (error) {
        console.error('Error formatting relative time:', error);
        return 'давно';
    }
}

/**
 * Правильное склонение слов для русского языка
 * @param {number} number - Число
 * @param {string} one - Форма для 1 (минута)
 * @param {string} few - Форма для 2-4 (минуты)
 * @param {string} many - Форма для 5+ (минут)
 * @returns {string} Правильная форма слова
 */
function pluralize(number, one, few, many) {
    const mod10 = number % 10;
    const mod100 = number % 100;
    
    if (mod10 === 1 && mod100 !== 11) {
        return one;
    } else if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) {
        return few;
    } else {
        return many;
    }
}

function toggleDropdown() {
    const trigger = document.querySelector('.dropdown-trigger');
    const menu = document.getElementById('dropdownMenu');

    if (isDropdownOpen) {
        trigger.classList.remove('active');
        menu.classList.remove('active');
        isDropdownOpen = false;
    } else {
        trigger.classList.add('active');
        menu.classList.add('active');
        isDropdownOpen = true;
    }
}

function selectSortOption(element, value, text) {
    document.querySelectorAll('.dropdown-item').forEach(item => {
        item.classList.remove('selected');
    });

    element.classList.add('selected');
    document.querySelector('.dropdown-text').textContent = text;
    document.getElementById('sortSelect').value = value;
    
    // Сбрасываем параметры для новой сортировки
    postsStartIndex = 0;
    postsAllLoaded = false;
    postsSortBy = value;
    
    // Очищаем посты и загружаем заново (только на главной странице)  
    if (document.getElementById('posts')) {
        fetchPosts({reset: true});
    }

    setTimeout(() => {
        toggleDropdown();
    }, 80);
}

document.addEventListener('click', function(event) {
    const container = document.querySelector('.dropdown-container');
    if (container && !container.contains(event.target) && isDropdownOpen && event.isTrusted) {
        toggleDropdown();
    }
});

// Дополнительная защита от случайного закрытия при touch событиях
document.addEventListener('touchstart', function(e) {
    const container = document.querySelector('.dropdown-container');
    if (container && !container.contains(e.target) && isDropdownOpen && e.touches.length === 1) {
        const startTime = Date.now();
        const startY = e.touches[0].clientY;
        
        document.addEventListener('touchend', function(endEvent) {
            const endTime = Date.now();
            const endY = endEvent.changedTouches[0].clientY;
            const timeDiff = endTime - startTime;
            const yDiff = Math.abs(endY - startY);
            
            // Только короткие касания без движения закрывают dropdown
            if (timeDiff < 300 && yDiff < 10) {
                toggleDropdown();
            }
        }, { once: true });
    }
});

document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape' && isDropdownOpen) {
        toggleDropdown();
    }
});

document.addEventListener('DOMContentLoaded', function () {
    // Скрываем все элементы до проверки авторизации
    hideAllAuthElements();
    
    // Обработка кликов вне меню уведомлений для закрытия
    document.addEventListener('click', function(event) {
        const notificationsMenu = document.getElementById('notificationsDropdownMenu');
        const notificationsBtn = document.getElementById('notificationsBtn');
        
        if (notificationsMenu && notificationsMenuVisible && 
            !notificationsMenu.contains(event.target) && 
            notificationsBtn && event.target !== notificationsBtn && 
            !notificationsBtn.contains(event.target)) {
            notificationsMenu.style.display = 'none';
            notificationsMenuVisible = false;
        }
    });
    
    // Проверяем авторизацию пользователя
    checkAuthStatus();
    
    const publishPostButton = document.getElementById('publishPostButton');
    if (publishPostButton) {
        publishPostButton.addEventListener('click', publishPost);
    }

    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) {
        sortSelect.addEventListener('change', function() {
            fetchPosts({reset: true});
        });
    }

    const mediaFiles = document.getElementById('mediaFiles');
    if (mediaFiles) {
        mediaFiles.addEventListener('change', displayMedia);
    }

    const postText = document.getElementById('postText');
    if (postText) {
        postText.addEventListener('input', autoResize);
        postText.addEventListener('input', updatePublishButton);
    }
    
    // Инициализация кнопок для уведомлений
    const markAllReadBtn = document.getElementById('markAllReadBtn');
    if (markAllReadBtn) {
        markAllReadBtn.addEventListener('click', markAllNotificationsAsRead);
    }
    
    const clearAllNotificationsBtn = document.getElementById('clearAllNotificationsBtn');
    if (clearAllNotificationsBtn) {
        clearAllNotificationsBtn.addEventListener('click', clearAllNotifications);
    }

    // Инициализация drag & drop
    initDragAndDrop();

    // Инициализация модального окна поделиться при загрузке
    initShareModal();
    
    // Инициализация модального окна удаления комментария
    initDeleteCommentModal();

    // Обновить счетчик постов
    fetch('/api/posts/count').then(response => response.json()).then(countData => {
        const postCountElement = document.getElementById('postCount');
        if (postCountElement) {
            if (countData.success) {
                postCountElement.textContent = `Всего постов: ${countData.count}`;
            } else {
                postCountElement.textContent = 'Всего постов: 0';
            }
        }
    });
    
    // Загружаем посты только на главной странице
    if (document.getElementById('posts')) {
    fetchPosts({reset: true});
    }
    
    // Обновляем время каждую минуту
    setInterval(updateAllRelativeTimes, 60000);
});

/**
 * Обновляет все относительные времена на странице
 */
function updateAllRelativeTimes() {
    document.querySelectorAll('[data-original-time]').forEach(elem => {
        const originalTime = elem.getAttribute('data-original-time');
        if (originalTime) {
            elem.textContent = formatRelativeTime(originalTime);
        }
    });
}

// Скрывать ошибку при новом вводе текста или выборе файла
const postText = document.getElementById('postText');
if (postText) {
    postText.addEventListener('input', () => {
        const el = document.getElementById('errorMessage');
        if (el) el.style.display = 'none';
    });
}
const mediaFiles = document.getElementById('mediaFiles');
if (mediaFiles) {
    mediaFiles.addEventListener('change', () => {
        const el = document.getElementById('errorMessage');
        if (el) el.style.display = 'none';
    });
}



// --- Функции для работы с постами ---
function hideAllAuthElements() {
    // Скрываем все элементы авторизации на время загрузки
    const authButtons = document.getElementById('authButtons');
    const userInfo = document.getElementById('userInfo');
    const createPostSection = document.getElementById('createPostSection');
    const notLoggedInMessage = document.getElementById('notLoggedInMessage');
    
    if (authButtons) authButtons.style.display = 'none';
    if (userInfo) userInfo.style.display = 'none';
    if (createPostSection) createPostSection.style.display = 'none';
    if (notLoggedInMessage) notLoggedInMessage.style.display = 'none';
}

async function checkAuthStatus() {
    try {
        const response = await fetch('/api/me', {
            method: 'GET',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            if (data.success && data.user) {
                currentUser = data.user;
                showUserInterface();
                return;
            }
        }
        
        currentUser = null;
        showGuestInterface();
        
    } catch (error) {
        console.error('Auth check error:', error);
        currentUser = null;
        showGuestInterface();
    }
}

function showUserInterface() {
    const authButtons = document.getElementById('authButtons');
    const userInfo = document.getElementById('userInfo');
    const createPostSection = document.getElementById('createPostSection');
    const notLoggedInMessage = document.getElementById('notLoggedInMessage');
    const userName = document.getElementById('userName');
    const userProfileName = document.getElementById('userProfileName');
    const userProfileAvatar = document.getElementById('userProfileAvatar');
    const userProfileDetails = document.querySelector('.user-profile-details');

    if (authButtons) authButtons.style.display = 'none';
    if (userInfo) userInfo.style.display = 'flex';
    if (createPostSection) createPostSection.style.display = 'block';
    if (notLoggedInMessage) notLoggedInMessage.style.display = 'none';
    if (userName) userName.textContent = currentUser.first_name;
    
    // Добавляем галочку верификации к имени пользователя
    const verifyBadge = currentUser.is_verified ? '<img src="/static/icons/verify.png" alt="✓" style="width: 16px; height: 16px; margin-left: 4px; vertical-align: middle;">' : '';
    if (userProfileName) {
        userProfileName.innerHTML = `${currentUser.first_name} ${currentUser.last_name || ''}`.trim() + verifyBadge;
    }
    if (userProfileAvatar) {
        userProfileAvatar.innerHTML = renderAvatar(currentUser, 44, true);
    }
    if (userProfileDetails) {
        let username = currentUser.username ? `<div class="user-profile-username">@${currentUser.username}</div>` : '';
        const verifyBadge = currentUser.is_verified ? '<img src="/static/icons/verify.png" alt="✓" style="width: 16px; height: 16px; margin-left: 4px; vertical-align: middle;">' : '';
        userProfileDetails.innerHTML = `<div class="user-profile-name">${currentUser.first_name} ${currentUser.last_name || ''}${verifyBadge}</div>${username}`;
    }
    
    // Обновляем аватарку в области создания поста
    const createPostAvatar = document.getElementById('createPostAvatar');
    if (createPostAvatar && currentUser) {
        createPostAvatar.innerHTML = renderAvatar(currentUser, 48, false);
    }
    
    // Запускаем проверку уведомлений
    startNotificationChecks();
    
    // Присоединяемся к комнате уведомлений через WebSocket
    if (typeof joinNotificationsRoom === 'function' && currentUser && currentUser.id) {
        setTimeout(() => {
            joinNotificationsRoom(currentUser.id);
        }, 1000); // Небольшая задержка для стабилизации соединения
    }
    
    // Инициализируем видимость drop zone (только для главной страницы)
    if (document.getElementById('imageDropZone')) {
        setTimeout(() => {
            updateDropZoneVisibility();
        }, 100);
    }
}

function showGuestInterface() {
    const authButtons = document.getElementById('authButtons');
    const userInfo = document.getElementById('userInfo');
    const createPostSection = document.getElementById('createPostSection');
    const notLoggedInMessage = document.getElementById('notLoggedInMessage');
    
    if (authButtons) authButtons.style.display = 'flex';
    if (userInfo) userInfo.style.display = 'none';
    if (createPostSection) createPostSection.style.display = 'none';
    if (notLoggedInMessage) notLoggedInMessage.style.display = 'block';
    
    // Останавливаем проверку уведомлений
    stopNotificationChecks();
    
    // Покидаем комнату уведомлений через WebSocket
    if (typeof leaveNotificationsRoom === 'function' && currentUser && currentUser.id) {
        leaveNotificationsRoom(currentUser.id);
    }
}

async function logout() {
    try {
        const response = await fetch('/api/logout', {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            currentUser = null;
            showGuestInterface();
            displaySuccessMessage('Выход выполнен успешно');
            // Очищаем поле ввода при выходе
            clearPostInput();
            // Полностью обновляем список постов после выхода (только на главной странице)
            if (document.getElementById('posts')) {
                fetchPosts({reset: true});
            }
        }
    } catch (error) {
        console.error('Logout error:', error);
        displayErrorMessage('Ошибка при выходе');
    }
}

function autoResize() {
    const textarea = document.getElementById('postText');
    if (textarea) {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    }
}

function updatePublishButton() {
    const postText = document.getElementById('postText');
    const publishBtn = document.getElementById('publishPostButton');
    
    if (postText && publishBtn) {
        const hasText = postText.value.trim().length > 0;
        const hasImages = typeof selectedFiles !== 'undefined' ? selectedFiles.length > 0 : false;
        
        publishBtn.disabled = !hasText && !hasImages;
        publishBtn.classList.toggle('active', hasText || hasImages);
    }
}

function fetchPosts({reset = false} = {}) {
    if (postsLoading || postsAllLoaded) return;
    postsLoading = true;
    
    // Показываем индикатор загрузки
    showPostsLoadingIndicator();
    
    const sortSelect = document.getElementById('sortSelect');
    postsSortBy = sortSelect ? sortSelect.value : postsSortBy;
    
    // Проверяем допустимые значения сортировки
    if (!['newest', 'oldest', 'popular'].includes(postsSortBy)) {
        postsSortBy = 'newest';
    }
    
    if (reset) {
        postsStartIndex = 0;
        postsAllLoaded = false;
        const postsContainer = document.getElementById('posts');
        if (postsContainer) postsContainer.innerHTML = '';
        window.lastPostsList = [];
    }
    
    fetch(`/posts?sort=${postsSortBy}&limit=${postsLimit}&start_index=${postsStartIndex}`)
        .then(response => response.json())
        .then(data => {
            hidePostsLoadingIndicator();
            
            if (!data.success) {
                console.error('Error fetching posts:', data.error || 'Unknown error');
                postsLoading = false;
                return;
            }
            
            const posts = data.posts || [];
            if (!Array.isArray(posts) || posts.length === 0) {
                postsAllLoaded = true;
            } else {
                const postsContainer = document.getElementById('posts');
                if (postsContainer) {
                    posts.forEach((post, index) => {
                        const postElement = createPostElement(post);
                        postsContainer.appendChild(postElement);
                        
                        // Добавляем анимацию появления с задержкой
                        setTimeout(() => {
                            postElement.classList.add('post-appearing');
                            
                            // Удаляем класс анимации после завершения
                            setTimeout(() => {
                                postElement.classList.remove('post-appearing');
                            }, 600);
                        }, index * 100); // Задержка между постами
                    });
                }
                window.lastPostsList = (window.lastPostsList || []).concat(posts);
                postsStartIndex += posts.length;
                postsAllLoaded = !data.has_more;
                
                // Адаптируем размер деликатного контента после загрузки постов
                setTimeout(adaptSensitiveContentSize, 300);
            }
            postsLoading = false;
        })
        .catch(error => {
            console.error('Error fetching posts:', error);
            hidePostsLoadingIndicator();
            postsLoading = false;
        });
}

// --- Обработчик скролла для инфинити-скролла ---
window.addEventListener('scroll', function() {
    if (postsLoading || postsAllLoaded) return;
    const scrollY = window.scrollY || window.pageYOffset;
    const viewport = window.innerHeight;
    const fullHeight = document.body.offsetHeight;
    if (scrollY + viewport > fullHeight - 400) { // 400px до низа
        fetchPosts();
    }
});

function getRandomGradient(seed = null) {
    // Список красивых градиентов
    const gradients = [
        'linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 100%)',
        'linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)',
        'linear-gradient(135deg, #fda085 0%, #f6d365 100%)',
        'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
        'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        'linear-gradient(135deg, #89f7fe 0%, #66a6ff 100%)',
        'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)',
        'linear-gradient(135deg, #ff9a9e 0%, #fad0c4 100%)',
        'linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)',
        'linear-gradient(135deg, #f6d365 0%, #fda085 100%)',
        'linear-gradient(135deg, #cfd9df 0%, #e2ebf0 100%)',
        'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
        'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
        'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
        'linear-gradient(135deg, #5ee7df 0%, #b490ca 100%)',
        'linear-gradient(135deg, #b2fefa 0%, #0ed2f7 100%)',
        'linear-gradient(135deg, #f77062 0%, #fe5196 100%)',
        'linear-gradient(135deg, #c471f5 0%, #fa71cd 100%)',
    ];
    let idx;
    if (seed) {
        // Простой хеш для детерминированного выбора
        let hash = 0;
        for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
        idx = Math.abs(hash) % gradients.length;
    } else {
        idx = Math.floor(Math.random() * gradients.length);
    }
    return gradients[idx];
}

function renderAvatar(user, size = 48, isProfile = false) {
    if (!user || !user.avatar_type) {
        // fallback: буква + уникальный градиент (по author, username, id или времени)
        const letter = (user && user.author ? user.author[0] : (user && user.username ? user.username[0] : '?')).toUpperCase();
        let gradSeed = (user && user.author && user.author !== 'Гость' && user.author !== 'Anonymous')
            ? user.author
            : (user && user.id ? String(user.id) : (user && user.time ? String(user.time) : String(Math.random())));
        const grad = getRandomGradient(gradSeed);
        return `<div class="avatar letter-avatar${isProfile ? ' profile-avatar' : ''}" style="background: ${grad}; width:${size}px;height:${size}px;line-height:${size}px;font-size:${Math.floor(size/2)}px;">${letter}</div>`;
    }
    if (user.avatar_type === 'image' && user.avatar_value) {
        return `<img class="avatar${isProfile ? ' profile-avatar' : ''}" src='${user.avatar_value}' alt='User' style="width:${size}px;height:${size}px;object-fit:cover;border-radius:50%;">`;
    }
    if (user.avatar_type === 'color' && user.avatar_value) {
        const letter = (user.first_name || user.username || '?')[0].toUpperCase();
        return `<div class="avatar letter-avatar${isProfile ? ' profile-avatar' : ''}" style="background:${user.avatar_value};width:${size}px;height:${size}px;line-height:${size}px;font-size:${Math.floor(size/2)}px;">${letter}</div>`;
    }
    // fallback: буква + уникальный градиент
    const letter = (user && user.author ? user.author[0] : (user && user.username ? user.username[0] : '?')).toUpperCase();
    let gradSeed = (user && user.author && user.author !== 'Гость' && user.author !== 'Anonymous')
        ? user.author
        : (user && user.id ? String(user.id) : (user && user.time ? String(user.time) : String(Math.random())));
    const grad = getRandomGradient(gradSeed);
    return `<div class="avatar letter-avatar${isProfile ? ' profile-avatar' : ''}" style="background: ${grad}; width:${size}px;height:${size}px;line-height:${size}px;font-size:${Math.floor(size/2)}px;">${letter}</div>`;
}

function createPostElement(post) {
    const postElement = document.createElement('div');
    postElement.className = 'post';
    postElement.setAttribute('data-post-id', post.id);
    const relativeTime = formatRelativeTime(post.time);

    let postText = post.text;
    const fullText = post.text; // Сохраняем полный текст
    if (postText.length > 100) {
        postText = postText.slice(0, 100) + '...';
    }

    // Аватарка для поста
    let avatarHtml = '';
    if (post.avatar_type === 'image' && post.avatar_value) {
        avatarHtml = `<img class="avatar clickable-avatar" src="${post.avatar_value}" alt="User" data-user-id="${post.user_id}" style="width:48px;height:48px;object-fit:cover;border-radius:50%;">`;
    } else if (post.avatar_type === 'color' && post.avatar_value) {
        const letter = (post.author || '?')[0].toUpperCase();
        avatarHtml = `<div class="avatar letter-avatar clickable-avatar" style="background:${post.avatar_value};width:48px;height:48px;line-height:48px;font-size:24px;" data-user-id="${post.user_id}">${letter}</div>`;
    } else {
        // fallback: буква + уникальный градиент (по author, иначе по id/time)
        const letter = (post.author || '?')[0].toUpperCase();
        let gradSeed = (post.author && post.author !== 'Гость' && post.author !== 'Anonymous')
            ? post.author
            : (post.id ? String(post.id) : (post.time ? String(post.time) : String(Math.random())));
        const grad = getRandomGradient(gradSeed);
        avatarHtml = `<div class="avatar letter-avatar clickable-avatar" style="background:${grad};width:48px;height:48px;line-height:48px;font-size:24px;" data-user-id="${post.user_id}">${letter}</div>`;
    }

    // Меню три точки
    let menuHtml = `<div class="post-menu-container">
        <button class="post-menu-btn" onclick="event.stopPropagation();togglePostMenu(this)">
            <span class="post-menu-dots">&#8942;</span>
        </button>
        <div class="post-dropdown-menu">
            <button class="post-menu-item view" onclick="event.stopPropagation();window.location.href='/posts/${post.id}'">Просмотр отдельно</button>
            <button class="post-menu-item share" onclick="event.stopPropagation();openShareModal('${post.id}')">Поделиться</button>`;
    
    // Если пользователь владелец поста
    if (post.is_owner) {
        menuHtml += `
            <button class="post-menu-item edit" onclick="event.stopPropagation();editPost('${post.id}')">Редактировать</button>
            <button class="post-menu-item delete" onclick="event.stopPropagation();deletePost('${post.id}')">Удалить</button>`;
    }
    // Если пользователь админ (но не владелец), добавляем кнопку удаления
    else if (currentUser && currentUser.is_admin) {
        menuHtml += `
            <button class="post-menu-item delete" onclick="event.stopPropagation();deletePostAsAdmin('${post.id}')">Удалить (админ)</button>`;
    }
    
    menuHtml += `</div></div>`;

    // Получаем реакции из объекта поста (оптимизация)
    const likes = post.reactions && typeof post.reactions.likes === 'number' ? post.reactions.likes : 0;
    const dislikes = post.reactions && typeof post.reactions.dislikes === 'number' ? post.reactions.dislikes : 0;
    const userReaction = post.user_reaction;

    // Создаем контент с медиафайлами
    let mediaHtml = '';
    const mediaFiles = post.media || post.images || []; // Поддержка старых данных
    
    if (mediaFiles.length > 0) {
        mediaHtml = '<div class="post-media">';
        mediaFiles.forEach(mediaItem => {
            if (mediaItem) {
                // Новый формат с объектами или старый формат со строками
                const path = typeof mediaItem === 'string' ? mediaItem : mediaItem.path;
                const type = typeof mediaItem === 'string' ? 'image' : (mediaItem.type || 'image');
                
                if (type === 'video') {
                    if (post.is_sensitive) {
                        mediaHtml += `
                            <div class="sensitive-content">
                                <video class="post-video blurred" controls preload="metadata">
                                    <source src="${path}" type="video/mp4">
                                    Ваш браузер не поддерживает видео.
                                </video>
                                <div class="sensitive-overlay">
                                    <div class="sensitive-warning">
                                        <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
                                        </svg>
                                        <span>Деликатный контент скрыт</span>
                                        <button class="show-sensitive-btn" onclick="showSensitiveContent(this)">Показать</button>
                                    </div>
                                </div>
                            </div>`;
                    } else {
                    mediaHtml += `
                        <video class="post-video" controls preload="metadata">
                            <source src="${path}" type="video/mp4">
                            Ваш браузер не поддерживает видео.
                        </video>`;
                    }
                } else {
                    if (post.is_sensitive) {
                        mediaHtml += `
                            <div class="sensitive-content">
                                <img class="post-image blurred" src="${path}" alt="Изображение поста" onclick="openImageModal('${path}')">
                                <div class="sensitive-overlay">
                                    <div class="sensitive-warning">
                                        <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
                                        </svg>
                                        <span>Деликатный контент скрыт</span>
                                        <button class="show-sensitive-btn" onclick="showSensitiveContent(this)">Показать</button>
                                    </div>
                                </div>
                            </div>`;
                } else {
                    mediaHtml += `<img class="post-image" src="${path}" alt="Изображение поста" onclick="openImageModal('${path}')">`;
                    }
                }
            }
        });
        mediaHtml += '</div>';
    }

    // Индикатор популярности для сортировки по популярности
    let popularityHtml = '';
    if (post.popularity_score !== undefined && postsSortBy === 'popular') {
        const score = post.popularity_score;
        let popularityIcon = '';
        let popularityClass = '';
        
        if (score > 5) {
            popularityIcon = '🔥';
            popularityClass = 'very-popular';
        } else if (score > 2) {
            popularityIcon = '⭐';
            popularityClass = 'popular';
        } else if (score > 0) {
            popularityIcon = '👍';
            popularityClass = 'liked';
        } else if (score === 0) {
            popularityIcon = '🙂';
            popularityClass = 'neutral';
        } else {
            popularityIcon = '👎';
            popularityClass = 'disliked';
        }
        
        popularityHtml = `<span class="popularity-indicator ${popularityClass}" title="Популярность: ${score}">${popularityIcon}</span>`;
    }

    // Галочка верификации для верифицированных пользователей
    const verifyBadge = post.is_verified ? '<img src="/static/icons/verify.png" alt="✓" style="width: 16px; height: 16px; margin-left: 6px; vertical-align: middle;">' : '';
    
    // Для админов не добавляем отдельную кнопку удаления, будет в меню с тремя точками
    let adminControls = '';

    postElement.innerHTML = `
        <div class="post-header" style="position: relative;">
            ${avatarHtml}
            <div class="author-info">
                <h3 class="author-name">${post.author}${verifyBadge}</h3>
                <div class="post-meta">
                    <span class="post-time" data-time="${post.time}">${relativeTime}</span>
                    ${popularityHtml}
                </div>
            </div>
            ${adminControls}
            ${menuHtml}
        </div>
        <div class="post-content">
            <p class="post-text" data-full-text="${fullText.replace(/"/g, '&quot;')}">${processLinksInText(postText)}</p>
            ${mediaHtml}
        </div>
        <div class="post-reactions" id="reactions-${post.id}">
            <button class="reaction-btn like-btn${userReaction === 'like' ? ' active' : ''}" id="like-btn-${post.id}" data-post-id="${post.id}" data-reaction="like" aria-label="Лайк">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.8" fill="none"/>
                </svg>
                <span class="like-count">${likes}</span>
            </button>
            <button class="reaction-btn dislike-btn${userReaction === 'dislike' ? ' active' : ''}" id="dislike-btn-${post.id}" data-post-id="${post.id}" data-reaction="dislike" aria-label="Дизлайк">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.8" fill="none"/>
                    <path d="M12 4.5L11.2 8.8L10.5 12L11.8 15.2L12 21.5M12 4.5L12.8 8.8L13.5 12L12.2 15.2L12 21.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span class="dislike-count">${dislikes}</span>
            </button>
            <button class="reaction-btn comment-btn" id="comment-btn-${post.id}" data-post-id="${post.id}" aria-label="Комментарии" onclick="openCommentsModal('${post.id}')">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" stroke="currentColor" stroke-width="1.8" fill="none"/>
                </svg>
                <span class="comment-count">${post.comment_count || 0}</span>
            </button>
        </div>
    `;

    // Медиафайлы уже включены в HTML выше, дополнительная обработка не требуется

    // Убрали переход по клику на пост
    // postElement.addEventListener('click', function () {
    //     window.location.href = `/posts/${post.id}`;
    // });

    // Остановить переход по клику на кнопки реакций
    postElement.querySelectorAll('.reaction-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
        });
    });

    // Добавляем обработчик клика на аватарку
    const avatarElement = postElement.querySelector('.clickable-avatar');
    if (avatarElement) {
        avatarElement.addEventListener('click', function(e) {
            e.stopPropagation();
            const userId = this.getAttribute('data-user-id');
            if (userId) {
                // Получаем username по user_id через API
                openUserProfile(userId);
            }
        });
        
        // Добавляем стили для указания на кликабельность
        avatarElement.style.cursor = 'pointer';
        avatarElement.title = 'Открыть профиль пользователя';
    }

    // Навешиваем явные обработчики на кнопки реакций
    const likeBtn = postElement.querySelector(`#like-btn-${post.id}`);
    const dislikeBtn = postElement.querySelector(`#dislike-btn-${post.id}`);
    [likeBtn, dislikeBtn].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', async function(e) {
                e.stopPropagation();
                if (!currentUser) {
                    showAuthPromptModal();
                    return;
                }
                const postId = btn.getAttribute('data-post-id');
                const reaction = btn.getAttribute('data-reaction');
                if (!postId || !reaction) return;
                btn.disabled = true;
                let url = '';
                if (reaction === 'like') {
                    url = `/api/posts/${postId}/like`;
                } else if (reaction === 'dislike') {
                    url = `/api/posts/${postId}/dislike`;
                } else {
                    btn.disabled = false;
                    return;
                }
                try {
                    const response = await fetch(url, {
                        method: 'POST',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' }
                    });
                    let data = null;
                    try {
                        data = await response.json();
                    } catch (err) {
                        // Если парсинг не удался, но ответ успешный, не показываем ошибку
                        if (response.ok) {
                            btn.disabled = false;
                            return;
                        } else {
                            throw err;
                        }
                    }
                    if (data && data.success && data.reactions) {
                        updateReactionsUI(postId, data.reactions, data.user_reaction);
                    } else if (data && data.error) {
                        displayErrorMessage(data.error);
                    }
                } catch (err) {
                    console.error('Ошибка при отправке реакции:', err);
                    displayErrorMessage('Ошибка при отправке реакции');
                } finally {
                    btn.disabled = false;
                }
            });
        }
    });

    // Адаптируем размер деликатного контента для нового поста
    setTimeout(adaptSensitiveContentSize, 100);
    
    return postElement;
}

// Функция для обновления UI реакций у поста
function updateReactionsUI(postId, reactions, userReaction) {
    const reactionsDiv = document.getElementById(`reactions-${postId}`);
    if (!reactionsDiv) return;
    const likeBtn = reactionsDiv.querySelector('.like-btn');
    const dislikeBtn = reactionsDiv.querySelector('.dislike-btn');
    if (likeBtn) {
        likeBtn.querySelector('.like-count').textContent = reactions.likes || 0;
        likeBtn.classList.toggle('active', userReaction === 'like');
    }
    if (dislikeBtn) {
        dislikeBtn.querySelector('.dislike-count').textContent = reactions.dislikes || 0;
        dislikeBtn.classList.toggle('active', userReaction === 'dislike');
    }
}

// Меню три точки для поста
function togglePostMenu(btn) {
    const menu = btn.nextElementSibling;
    // Если меню уже открыто, закрываем
    if (menu.style.display === 'block') {
        menu.style.display = 'none';
        return;
    }
    // Закрываем все остальные меню
    document.querySelectorAll('.post-dropdown-menu').forEach(m => {
        m.style.display = 'none';
    });
    menu.style.display = 'block';
    
    // Улучшенная обработка закрытия меню
    setTimeout(() => {
        // Обработчик кликов
        const clickHandler = function(e) {
            if (e.isTrusted && !menu.contains(e.target) && e.target !== btn) {
                closeAllPostMenus();
                document.removeEventListener('click', clickHandler);
            }
        };
        
        // Обработчик touch событий для мобильных
        const touchHandler = function(e) {
            if (e.touches.length === 1 && !menu.contains(e.target) && e.target !== btn) {
                const startTime = Date.now();
                const startY = e.touches[0].clientY;
                
                const touchEndHandler = function(endEvent) {
                    const endTime = Date.now();
                    const endY = endEvent.changedTouches[0].clientY;
                    const timeDiff = endTime - startTime;
                    const yDiff = Math.abs(endY - startY);
                    
                    // Только короткие касания без движения закрывают меню
                    if (timeDiff < 300 && yDiff < 10) {
                        closeAllPostMenus();
                        document.removeEventListener('click', clickHandler);
                        document.removeEventListener('touchstart', touchHandler);
                    }
                    
                    document.removeEventListener('touchend', touchEndHandler);
                };
                
                document.addEventListener('touchend', touchEndHandler, { once: true });
            }
        };
        
        document.addEventListener('click', clickHandler);
        document.addEventListener('touchstart', touchHandler, { once: true });
    }, 10);
}

function closeAllPostMenus(e) {
    document.querySelectorAll('.post-dropdown-menu').forEach(menu => {
        menu.style.display = 'none';
    });
}

// Закрывать меню при показе любых модальных окон
function showModal(modalId) {
    closeAllPostMenus();
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'flex';
    }
}

// Функция для открытия модального окна поделиться
function openShareModal(postId) {
    // Закрываем все меню постов
    closeAllPostMenus();
    
    const modal = document.getElementById('shareModal');
    const input = document.getElementById('shareLinkInput');
    
    if (!modal || !input) {
        console.error('Модальное окно или поле ввода не найдены');
        return;
    }
    
    // Устанавливаем URL для поделиться
    const url = `${window.location.origin}/posts/${postId}`;
    input.value = url;
    
    // Показываем модальное окно
    modal.style.display = 'flex';
}

// Модальное окно для авторизации/регистрации при попытке лайка/дизлайка неавторизованным пользователем
function showAuthPromptModal() {
    // Закрываем все меню постов
    closeAllPostMenus();
    
    const modal = document.getElementById('authPromptModal');
    if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        
        const loginBtn = document.getElementById('authPromptLoginBtn');
        const registerBtn = document.getElementById('authPromptRegisterBtn');
        const closeBtn = document.getElementById('authPromptCloseBtn');
        
        if (loginBtn) loginBtn.onclick = function() { window.location.href = '/login'; };
        if (registerBtn) registerBtn.onclick = function() { window.location.href = '/register'; };
        if (closeBtn) closeBtn.onclick = function() { 
            hideAuthPromptModal();
        };
    } else {
        alert('Чтобы поставить реакцию, войдите или зарегистрируйтесь!');
    }
}

function hideAuthPromptModal() {
    const modal = document.getElementById('authPromptModal');
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }
}

// После публикации поста сбрасываем список и подгружаем заново
async function publishPost() {
    if (!currentUser) {
        displayErrorMessage('Для создания постов необходимо войти в аккаунт');
        return;
    }
    
    const text = document.getElementById('postText').value.trim();
    const publishBtn = document.getElementById('publishPostButton');
    
    if (text === '' && (typeof selectedFiles === 'undefined' || selectedFiles.length === 0)) {
        displayErrorMessage('Пожалуйста, введите текст поста или добавьте изображение!');
        return;
    }
    
    if (publishBtn) publishBtn.disabled = true;
    
    // Показываем прогресс
    showUploadProgress();
    
    try {
    const formData = new FormData();
    if (text) {
        formData.append('postText', text);
    }
        
                         // Обрабатываем и добавляем медиафайлы
        if (typeof selectedFiles !== 'undefined' && selectedFiles.length > 0) {
             updateProgress(10, 'Обработка файлов...');
             
             for (let i = 0; i < selectedFiles.length; i++) {
                 const file = selectedFiles[i];
                 
                 // Сжимаем изображения, видео оставляем как есть
                 let processedFile = file;
                 if (file.type.startsWith('image/')) {
                     processedFile = await compressImage(file);
                 }
                 
                 formData.append('mediaFiles', processedFile);
                 
                 // Обновляем прогресс обработки
                 const progress = 10 + (i + 1) * 30 / selectedFiles.length;
                 updateProgress(progress, `Обработано ${i + 1} из ${selectedFiles.length} файлов`);
             }
         }
         
         updateProgress(50, 'Отправка поста...');
         
        const response = await fetch('/posts', {
            method: 'POST',
             credentials: 'include',
             body: formData
         });
         
         const data = await response.json();
         
        if (data.success) {
             updateProgress(100, 'Пост опубликован!');
            clearPostInput();
             displaySuccessMessage(data.message);
             if (document.getElementById('posts')) {
                 fetchPosts({reset: true});
             }
             
             setTimeout(() => {
                 hideUploadProgress();
             }, 1000);
        } else {
             hideUploadProgress();
             displayErrorMessage(data.error || 'Ошибка при публикации поста');
        }
    } catch (error) {
        console.error('Error publishing post:', error);
        hideUploadProgress();
        displayErrorMessage('Ошибка при публикации поста');
    } finally {
        if (publishBtn) publishBtn.disabled = false;
    }
}


// Массив для хранения выбранных файлов
let selectedFiles = [];

function displayMedia() {
    const mediaInput = document.getElementById('mediaFiles');
    if (mediaInput && mediaInput.files) {
        // Добавляем новые файлы к существующим
        const newFiles = Array.from(mediaInput.files);
        addFilesToSelection(newFiles);
        // Очищаем input для возможности выбора тех же файлов повторно
        mediaInput.value = '';
    }
}

function addFilesToSelection(files) {
    const maxFiles = 5;
    const maxImageSize = 10 * 1024 * 1024; // 10MB для изображений
    const maxVideoSize = 50 * 1024 * 1024; // 50MB для видео
    
    files.forEach(file => {
        // Проверяем лимиты
        if (selectedFiles.length >= maxFiles) {
            showUploadError(`Максимум ${maxFiles} файлов`);
            return;
        }
        
        // Проверяем тип файла
        if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
            showUploadError(`Файл "${file.name}" не является изображением или видео`);
            return;
        }
        
        // Проверяем размер файла
        if (file.type.startsWith('image/') && file.size > maxImageSize) {
            showUploadError(`Изображение "${file.name}" слишком большое (максимум 10МБ)`);
            return;
        }
        
        if (file.type.startsWith('video/') && file.size > maxVideoSize) {
            showUploadError(`Видео "${file.name}" слишком большое (максимум 50МБ)`);
            return;
        }
        
        // Проверяем, не добавлен ли уже этот файл
        const isDuplicate = selectedFiles.some(f => 
            f.name === file.name && f.size === file.size && f.lastModified === file.lastModified
        );
        
        if (!isDuplicate) {
            selectedFiles.push(file);
        }
    });
    
    updateMediaPreview();
    updateDropZoneVisibility();
    updatePublishButton();
    hideUploadError();
}

function updateMediaPreview() {
    const mediaPreview = document.getElementById('imagePreview');
    mediaPreview.innerHTML = '';
    
    selectedFiles.forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            const previewItem = document.createElement('div');
            previewItem.className = 'preview-media-item';
            
            if (file.type.startsWith('image/')) {
                previewItem.innerHTML = `
                    <img src="${e.target.result}" alt="Preview ${index + 1}">
                    <button class="remove-media-btn" onclick="removeMedia(${index})" aria-label="Удалить изображение"></button>
                `;
            } else if (file.type.startsWith('video/')) {
                previewItem.innerHTML = `
                    <video controls muted>
                        <source src="${e.target.result}" type="${file.type}">
                        Ваш браузер не поддерживает видео.
                    </video>
                    <button class="remove-media-btn" onclick="removeMedia(${index})" aria-label="Удалить видео"></button>
                `;
            }
            
            mediaPreview.appendChild(previewItem);
        };
        reader.readAsDataURL(file);
    });
}

function removeMedia(index) {
    // Проверяем корректность индекса
    if (index < 0 || index >= selectedFiles.length) {
        console.error('Неверный индекс для удаления файла:', index);
        return;
    }
    
    // Находим элемент превью для анимации
    const mediaPreview = document.getElementById('imagePreview');
    const mediaItems = mediaPreview.querySelectorAll('.preview-media-item');
    
    if (mediaItems[index]) {
        // Добавляем класс анимации удаления
        mediaItems[index].classList.add('removing');
        
        // Ждем завершения анимации, затем удаляем
        setTimeout(() => {
            // Удаляем из массива selectedFiles
            selectedFiles.splice(index, 1);
            
            // Обновляем интерфейс
            updateMediaPreview();
            updateDropZoneVisibility();
            updatePublishButton();
            
            // Если нет файлов, сбрасываем input file
            if (selectedFiles.length === 0) {
                const fileInput = document.getElementById('mediaFiles');
                if (fileInput) {
                    fileInput.value = '';
                }
                hideUploadError();
            }
            
            // Показываем сообщение об удалении
            showUploadError('Файл удален', true);
        }, 400); // Время анимации
    } else {
        // Если элемент не найден, удаляем без анимации
        selectedFiles.splice(index, 1);
        updateMediaPreview();
        updateDropZoneVisibility();
        updatePublishButton();
        
        if (selectedFiles.length === 0) {
            const fileInput = document.getElementById('mediaFiles');
            if (fileInput) {
                fileInput.value = '';
            }
            hideUploadError();
        }
        
        showUploadError('Файл удален', true);
    }
}

function updateDropZoneVisibility() {
    const dropZone = document.getElementById('imageDropZone');
    const imagePreview = document.getElementById('imagePreview');
    
    if (!dropZone || !imagePreview || typeof selectedFiles === 'undefined') return;
    
    if (selectedFiles.length === 0) {
        dropZone.classList.add('hidden');
        imagePreview.style.display = 'none';
    } else {
        dropZone.classList.add('hidden');
        imagePreview.style.display = 'flex';
    }
}

function showDropZone() {
    const dropZone = document.getElementById('imageDropZone');
    if (dropZone && selectedFiles.length === 0) {
        dropZone.classList.remove('hidden');
    }
}

function hideDropZone() {
    const dropZone = document.getElementById('imageDropZone');
    if (dropZone) {
        dropZone.classList.add('hidden');
    }
}

function showUploadError(message, isSuccess = false) {
    const errorElement = document.getElementById('uploadError');
    errorElement.textContent = message;
    errorElement.style.display = 'block';
    
    // Меняем стили в зависимости от типа сообщения
    if (isSuccess) {
        errorElement.style.background = 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)';
        errorElement.style.color = '#065f46';
        errorElement.style.borderColor = '#a7f3d0';
    } else {
        errorElement.style.background = 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)';
        errorElement.style.color = '#991b1b';
        errorElement.style.borderColor = '#fecaca';
    }
    
    // Автоматически скрываем через 3 секунды
    setTimeout(() => {
        hideUploadError();
    }, 3000);
}

function hideUploadError() {
    const errorElement = document.getElementById('uploadError');
    errorElement.style.display = 'none';
    errorElement.textContent = '';
}

// Инициализация drag & drop функциональности
function initDragAndDrop() {
    const dropZone = document.getElementById('imageDropZone');
    const createPostSection = document.getElementById('createPostSection');
    
    if (!dropZone || !createPostSection) return;

    // Клик по зоне открывает файловый диалог
    dropZone.addEventListener('click', () => {
        document.getElementById('mediaFiles').click();
    });

    // Показываем drop zone при наведении на всю область создания поста
    createPostSection.addEventListener('dragenter', (e) => {
        if (hasMediaFiles(e.dataTransfer)) {
            e.preventDefault();
            showDropZone();
        }
    });

    // Предотвращаем стандартное поведение браузера для всей области
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        createPostSection.addEventListener(eventName, preventDefaults, false);
        document.body.addEventListener(eventName, preventDefaults, false);
    });

    // Подсвечиваем зону при наведении файла на любую часть области публикации
    ['dragenter', 'dragover'].forEach(eventName => {
        createPostSection.addEventListener(eventName, (e) => {
            if (hasMediaFiles(e.dataTransfer)) {
                showDropZone();
                highlight();
            }
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        createPostSection.addEventListener(eventName, (e) => {
            if (eventName === 'dragleave') {
                // Проверяем, что курсор действительно покинул всю область публикации
                if (!createPostSection.contains(e.relatedTarget)) {
                    setTimeout(() => {
                        unhighlight();
                        if (selectedFiles.length === 0) {
                            hideDropZone();
                        }
                    }, 100);
                }
            } else if (eventName === 'drop') {
                unhighlight();
                handleDrop(e);
            }
        }, false);
    });

    // Добавляем поддержку вставки изображений через Ctrl+V
    document.addEventListener('paste', handlePaste);

    function hasMediaFiles(dataTransfer) {
        if (!dataTransfer || !dataTransfer.items) return false;
        
        for (let i = 0; i < dataTransfer.items.length; i++) {
            if (dataTransfer.items[i].type.startsWith('image/') || 
                dataTransfer.items[i].type.startsWith('video/')) {
                return true;
            }
        }
        return false;
    }

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    function highlight() {
        const currentDropZone = document.getElementById('imageDropZone');
        if (currentDropZone) {
            currentDropZone.classList.add('drag-over');
        }
    }

    function unhighlight() {
        const currentDropZone = document.getElementById('imageDropZone');
        if (currentDropZone) {
            currentDropZone.classList.remove('drag-over');
        }
    }

    function handleDrop(e) {
        const dt = e.dataTransfer;
        const files = dt.files;
        addFilesToSelection(Array.from(files));
    }

    function handlePaste(e) {
        // Проверяем, что курсор находится в области создания поста
        const activeElement = document.activeElement;
        const postTextArea = document.getElementById('postText');
        const currentCreatePostSection = document.getElementById('createPostSection');
        
        if (activeElement === postTextArea || (currentCreatePostSection && currentCreatePostSection.contains(activeElement))) {
            const items = e.clipboardData.items;
            const mediaFiles = [];
            
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.startsWith('image/') || items[i].type.startsWith('video/')) {
                    const file = items[i].getAsFile();
                    if (file) {
                        mediaFiles.push(file);
                    }
                }
            }
            
            if (mediaFiles.length > 0) {
                e.preventDefault();
                showDropZone();
                addFilesToSelection(mediaFiles);
                
                // Показываем сообщение об успешной вставке
                const fileWord = mediaFiles.length === 1 ? 'файл' : 'файла';
                showUploadError(`Вставлено ${mediaFiles.length} ${fileWord}`, true);
            }
        }
    }
}

// Сжатие изображения перед отправкой
async function compressImage(file, maxWidth = 1920, quality = 0.8) {
    return new Promise((resolve) => {
        if (!file.type.startsWith('image/')) {
            resolve(file);
            return;
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();

        img.onload = function() {
            // Вычисляем новые размеры
            let { width, height } = img;
            if (width > maxWidth) {
                height = (height * maxWidth) / width;
                width = maxWidth;
            }

            canvas.width = width;
            canvas.height = height;

            // Рисуем изображение на canvas
            ctx.drawImage(img, 0, 0, width, height);

            // Конвертируем в blob
            canvas.toBlob((blob) => {
                if (blob && blob.size < file.size) {
                    // Создаем новый файл с сжатым содержимым
                    const compressedFile = new File([blob], file.name, {
                        type: file.type,
                        lastModified: file.lastModified
                    });
                    resolve(compressedFile);
                } else {
                    resolve(file);
                }
            }, file.type, quality);
        };

        img.onerror = () => resolve(file);
        img.src = URL.createObjectURL(file);
    });
}

// Функции для работы с прогресс-баром
function showUploadProgress() {
    const progressContainer = document.getElementById('progressContainer');
    if (progressContainer) {
        progressContainer.style.display = 'block';
        updateProgress(0, 'Подготовка...');
    }
}

function updateProgress(percent, message) {
    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');
    
    if (progressFill) {
        progressFill.style.width = `${percent}%`;
    }
    
    if (progressText) {
        progressText.textContent = message || `${Math.round(percent)}%`;
    }
}

function hideUploadProgress() {
    const progressContainer = document.getElementById('progressContainer');
    if (progressContainer) {
        progressContainer.style.display = 'none';
    }
}

function clearPostInput() {
    const postText = document.getElementById('postText');
    const mediaFiles = document.getElementById('mediaFiles');
    if (postText) postText.value = '';
    if (mediaFiles) mediaFiles.value = '';
    
    // Очищаем массив выбранных файлов (только на главной странице)
    if (typeof selectedFiles !== 'undefined') {
        selectedFiles = [];
        updateMediaPreview();
        updateDropZoneVisibility();
        updatePublishButton();
        hideUploadError();
    }
}

function displaySuccessMessage(msg) {
    const el = document.getElementById('successMessage');
    if (el) {
        el.querySelector('span').textContent = msg;
        el.style.display = 'block';
        setTimeout(() => { el.style.display = 'none';         }, 2000);
    }
}

// Функция для открытия изображения в модальном окне
function openImageModal(imageSrc) {
    const modal = document.getElementById('imageModal');
    const modalImg = document.getElementById('modalImage');
    
    if (modal && modalImg) {
        modal.style.display = 'flex';
        modalImg.src = imageSrc;
        modalImg.style.maxHeight = '90vh';
        modalImg.style.maxWidth = '90vw';
        modalImg.style.margin = 'auto';
        
        setTimeout(() => {
            modal.style.opacity = '1';
        }, 10);
    }
}

// Функция для закрытия модального окна изображения
function closeImageModal() {
    const modal = document.getElementById('imageModal');
    if (modal) {
        modal.style.opacity = '0';
        setTimeout(() => {
            modal.style.display = 'none';
        }, 300);
    }
}

// Закрытие модального окна по клику вне изображения
document.addEventListener('DOMContentLoaded', function() {
    const imageModal = document.getElementById('imageModal');
    if (imageModal) {
        imageModal.addEventListener('click', function(event) {
            if (event.target === imageModal) {
                closeImageModal();
            }
        });
    }
});
function displayErrorMessage(msg, persistent = false) {
    // Закрываем все меню постов
    closeAllPostMenus();
    
    // Показываем модальное окно ошибки
    const modal = document.getElementById('errorModal');
    const text = document.getElementById('errorModalText');
    if (modal && text) {
        text.textContent = msg;
        modal.style.display = 'flex';
        // Фокус на кнопке
        const okBtn = document.getElementById('errorModalOkBtn');
        if (okBtn) {
            okBtn.focus();
            okBtn.onclick = function() {
                modal.style.display = 'none';
            };
        }
    }
}

// Функция для inline редактирования поста
async function editPost(postId) {
    if (!currentUser) {
        displayErrorMessage('Необходима авторизация для редактирования постов');
        return;
    }

    // Закрываем все меню постов
    closeAllPostMenus();

    // Находим пост в DOM
    const postElement = document.querySelector(`[data-post-id="${postId}"]`);
    
    if (!postElement) {
        displayErrorMessage('Пост не найден');
        return;
    }

    const postContentElement = postElement.querySelector('.post-content');
    const postTextElement = postElement.querySelector('.post-text');
    
    if (!postContentElement || !postTextElement) {
        displayErrorMessage('Не удалось найти контент поста');
        return;
    }

    // Если уже редактируется, выходим
    if (postElement.classList.contains('post-editing')) {
        return;
    }

    const currentText = postTextElement.getAttribute('data-full-text') || postTextElement.textContent;
    
    // Добавляем класс редактирования к посту
    postElement.classList.add('post-editing');
    
    // Сохраняем оригинальный HTML
    const originalContent = postContentElement.innerHTML;
    
    // Создаем элементы редактирования
    const editContainer = document.createElement('div');
    editContainer.innerHTML = `
        <textarea class="post-edit-textarea" rows="4">${currentText}</textarea>
        <div class="post-edit-actions">
            <button class="post-edit-cancel-btn">Отмена</button>
            <button class="post-edit-save-btn">Сохранить</button>
        </div>
    `;
    
    // Заменяем содержимое
    postContentElement.innerHTML = '';
    postContentElement.appendChild(editContainer);
    
    const textarea = editContainer.querySelector('.post-edit-textarea');
    const saveBtn = editContainer.querySelector('.post-edit-save-btn');
    const cancelBtn = editContainer.querySelector('.post-edit-cancel-btn');
    
    // Фокусируемся на textarea
    setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }, 100);

    // Функция отмены редактирования
    const cancelEdit = () => {
        postElement.classList.remove('post-editing');
        postContentElement.innerHTML = originalContent;
    };

    // Функция сохранения
    const saveEdit = async () => {
        const newText = textarea.value.trim();
        
        if (newText === '') {
            displayErrorMessage('Текст поста не может быть пустым');
            return;
        }

        if (newText === currentText.trim()) {
            // Текст не изменился
            cancelEdit();
            return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Сохранение...';

        try {
            const response = await fetch(`/api/posts/${postId}/edit`, {
                method: 'PUT',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    text: newText
                })
            });

            const data = await response.json();

            if (data.success) {
                // Обновляем текст поста
                const updatedText = data.new_text;
                
                // Обрезаем текст для отображения если нужно
                let displayText = updatedText;
                if (updatedText.length > 100) {
                    displayText = updatedText.slice(0, 100) + '...';
                }
                
                // Восстанавливаем оригинальную структуру с новым текстом
                postContentElement.innerHTML = originalContent;
                const newPostTextElement = postContentElement.querySelector('.post-text');
                if (newPostTextElement) {
                    newPostTextElement.setAttribute('data-full-text', updatedText);
                    newPostTextElement.textContent = displayText;
                }
                
                postElement.classList.remove('post-editing');
                displaySuccessMessage('Пост успешно обновлен!');
            } else {
                displayErrorMessage(data.error || 'Ошибка при редактировании поста');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Сохранить';
            }
        } catch (error) {
            console.error('Error editing post:', error);
            displayErrorMessage('Ошибка при редактировании поста');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Сохранить';
        }
    };

    // Обработчики событий
    cancelBtn.addEventListener('click', cancelEdit);
    saveBtn.addEventListener('click', saveEdit);
    
    // Сохранение по Ctrl+Enter
    textarea.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.key === 'Enter') {
            e.preventDefault();
            saveEdit();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelEdit();
        }
    });
}

// Функция для удаления поста
// Функция переключения метки деликатного контента
async function toggleSensitivePost(postId, currentSensitive) {
    if (!currentUser || !currentUser.is_admin) {
        displayErrorMessage('Доступ запрещен');
        return;
    }

    try {
        const response = await fetch(`/api/admin/posts/${postId}/toggle-sensitive`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        const result = await response.json();

        if (result.success) {
            const postElement = document.querySelector(`[data-post-id="${postId}"]`);
            if (postElement) {
                // Обновляем состояние поста
                const mediaElements = postElement.querySelectorAll('.post-image, .post-video');
                const overlayElements = postElement.querySelectorAll('.sensitive-overlay');
                
                if (result.is_sensitive) {
                    // Добавляем метку деликатного контента
                    mediaElements.forEach(media => {
                        media.classList.add('blurred');
                    });
                    
                    // Добавляем оверлей если его нет
                    mediaElements.forEach(media => {
                        if (!media.parentElement.querySelector('.sensitive-overlay')) {
                            const overlay = document.createElement('div');
                            overlay.className = 'sensitive-overlay';
                            overlay.innerHTML = `
                                <div class="sensitive-warning">
                                    <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
                                    </svg>
                                    <span>Деликатный контент скрыт</span>
                                    <button class="show-sensitive-btn" onclick="showSensitiveContent(this)">Показать</button>
                                </div>
                            `;
                            media.parentElement.appendChild(overlay);
                        }
                    });
                } else {
                    // Убираем метку деликатного контента
                    mediaElements.forEach(media => {
                        media.classList.remove('blurred');
                    });
                    
                    // Убираем оверлей
                    overlayElements.forEach(overlay => {
                        overlay.remove();
                    });
                }
                
                // Обновляем текст кнопки в меню
                const menuButton = postElement.querySelector('.toggle-sensitive');
                if (menuButton) {
                    menuButton.textContent = result.is_sensitive ? 'Убрать деликатный контент' : 'Пометить как деликатный';
                }
            }
            
            displaySuccessMessage(result.message);
        } else {
            displayErrorMessage(result.error || 'Ошибка при изменении метки деликатного контента');
        }
    } catch (error) {
        console.error('Ошибка при изменении метки деликатного контента:', error);
        displayErrorMessage('Ошибка при изменении метки деликатного контента');
    }
}

// Функция удаления поста админом
async function deletePostAsAdmin(postId) {
    if (!currentUser || !currentUser.is_admin) {
        displayErrorMessage('У вас нет прав для удаления постов');
        return;
    }
    
    if (!confirm('Вы уверены, что хотите удалить этот пост? Это действие необратимо.')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/admin/posts/${postId}/delete`, {
            method: 'DELETE',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Удаляем пост из DOM
            const postElement = document.querySelector(`[data-post-id="${postId}"]`);
            if (postElement) {
                postElement.remove();
            }
            displaySuccessMessage('Пост успешно удален админом');
        } else {
            displayErrorMessage(data.error || 'Ошибка при удалении поста');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        displayErrorMessage('Ошибка сети при удалении поста');
    }
}

async function deletePost(postId) {
    if (!currentUser) {
        displayErrorMessage('Необходима авторизация для удаления постов');
        return;
    }

    // Закрываем все меню постов
    closeAllPostMenus();

    // Показываем модальное окно подтверждения удаления
    const modal = document.getElementById('deletePostModal');
    const confirmBtn = document.getElementById('confirmDeleteBtn');
    const cancelBtn = document.getElementById('cancelDeleteBtn');
    
    if (!modal || !confirmBtn || !cancelBtn) {
        displayErrorMessage('Модальное окно удаления не найдено');
        return;
    }

    modal.style.display = 'flex';
    
    // Фокусируемся на кнопке отмены (безопасный выбор)
    setTimeout(() => {
        cancelBtn.focus();
    }, 100);

    // Функция для закрытия модального окна
    const closeModal = () => {
        modal.style.display = 'none';
    };

    // Обработчик подтверждения удаления
    const handleConfirm = async () => {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Удаление...';

        try {
            const response = await fetch(`/api/posts/${postId}/delete`, {
                method: 'DELETE',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (data.success) {
                // Закрываем модальное окно
                closeModal();
                
                // Находим и удаляем пост из DOM с быстрой анимацией
                const postElement = document.querySelector(`[data-post-id="${postId}"]`);
                
                if (postElement) {
                    // Добавляем быструю анимацию удаления
                    postElement.classList.add('post-deleting');
                    postElement.classList.add('post-deleted');
                    
                    setTimeout(() => {
                        postElement.remove();
                        
                        // Обновляем счетчик постов
                        fetch('/api/posts/count')
                            .then(response => response.json())
                            .then(countData => {
                                const postCountElement = document.getElementById('postCount');
                                if (postCountElement && countData.success) {
                                    postCountElement.textContent = `Всего постов: ${countData.count}`;
                                }
                            })
                            .catch(console.error);
                    }, 150); // Быстрее в 2 раза
                }
                
                displaySuccessMessage('Пост успешно удален!');
            } else {
                displayErrorMessage(data.error || 'Ошибка при удалении поста');
            }
        } catch (error) {
            console.error('Error deleting post:', error);
            displayErrorMessage('Ошибка при удалении поста');
        } finally {
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Удалить';
        }
    };

    // Удаляем предыдущие обработчики событий
    confirmBtn.replaceWith(confirmBtn.cloneNode(true));
    cancelBtn.replaceWith(cancelBtn.cloneNode(true));

    // Получаем новые элементы после замены
    const newConfirmBtn = document.getElementById('confirmDeleteBtn');
    const newCancelBtn = document.getElementById('cancelDeleteBtn');

    // Добавляем обработчики событий
    newConfirmBtn.addEventListener('click', handleConfirm);
    newCancelBtn.addEventListener('click', closeModal);

    // Закрытие по клику вне модального окна
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });

    // Закрытие по нажатию Escape
    const handleEscape = (e) => {
        if (e.key === 'Escape') {
            closeModal();
            document.removeEventListener('keydown', handleEscape);
        }
    };
    document.addEventListener('keydown', handleEscape);
}

// Функции для работы с модальным окном поделиться
function initShareModal() {
    const modal = document.getElementById('shareModal');
    const closeBtn = document.getElementById('closeShareModal');
    const copyBtn = document.getElementById('copyShareLinkBtn');
    
    if (closeBtn) {
        closeBtn.onclick = function() {
            modal.style.display = 'none';
        };
    }
    
    if (copyBtn) {
        copyBtn.onclick = function() {
            copyShareLink();
        };
    }
    
    // Закрытие при клике вне модального окна
    if (modal) {
        modal.onclick = function(event) {
            if (event.target === modal) {
                modal.style.display = 'none';
            }
        };
    }
}

function copyShareLink() {
    const input = document.getElementById('shareLinkInput');
    const copyBtn = document.getElementById('copyShareLinkBtn');
    const copyText = copyBtn.querySelector('.copy-text');
    const copyIcon = copyBtn.querySelector('.copy-icon');
    
    if (!input) {
        console.error('Элемент shareLinkInput не найден');
        return;
    }
    
    if (!input.value) {
        console.error('Ссылка пустая');
        return;
    }
    
    // Анимация начала копирования
    copyBtn.classList.add('copying');
    copyText.textContent = 'Копирую...';
    copyIcon.style.transform = 'rotate(180deg)';
    
    // Проверяем доступность navigator.clipboard
    if (navigator.clipboard && window.isSecureContext) {
        // Современный метод
        navigator.clipboard.writeText(input.value).then(() => {
            showCopySuccess();
        }).catch((err) => {
            console.error('Ошибка clipboard API:', err);
            // Fallback
            fallbackCopyTextToClipboard(input.value);
        });
    } else {
        // Fallback для старых браузеров или HTTP
        fallbackCopyTextToClipboard(input.value);
    }
    
    function fallbackCopyTextToClipboard(text) {
        try {
            input.select();
            input.setSelectionRange(0, 99999); // Для мобильных устройств
            const successful = document.execCommand('copy');
            if (successful) {
                showCopySuccess();
            } else {
                console.error('execCommand вернул false');
                showError();
            }
        } catch (err) {
            console.error('Ошибка execCommand:', err);
            showError();
        }
    }
    
    function showCopySuccess() {
        // Анимация успешного копирования
        copyBtn.classList.remove('copying');
        copyBtn.classList.add('copied');
        copyText.textContent = 'Скопировано!';
        copyIcon.innerHTML = `<svg width="14" height="14" fill="none" viewBox="0 0 24 24">
            <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;
        copyIcon.style.transform = 'scale(1.2)';
        
        // Возврат к исходному состоянию
        setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyText.textContent = 'Копировать';
            copyIcon.innerHTML = `<rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="2"/>
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" stroke="currentColor" stroke-width="2"/>`;
            copyIcon.style.transform = 'scale(1) rotate(0deg)';
        }, 2000);
    }
    
    function showError() {
        // Анимация ошибки
        copyBtn.classList.remove('copying');
        copyText.textContent = 'Ошибка';
        
        setTimeout(() => {
            copyText.textContent = 'Копировать';
            copyIcon.style.transform = 'scale(1) rotate(0deg)';
        }, 1000);
        
        alert('Не удалось скопировать ссылку. Попробуйте выделить и скопировать вручную.');
    }
}

// Модальное окно комментариев для главной страницы
let currentCommentsPostId = null;
let commentToDelete = null;

// Функции для управления индикатором загрузки постов
let loadingIndicatorTimeout = null;

function showPostsLoadingIndicator() {
    // Показываем индикатор с небольшой задержкой, чтобы избежать мигания при быстрой загрузке
    loadingIndicatorTimeout = setTimeout(() => {
        const indicator = document.getElementById('postsLoadingIndicator');
        if (indicator) {
            indicator.style.display = 'flex';
            // Добавляем класс show для плавной анимации
            setTimeout(() => {
                indicator.classList.add('show');
            }, 10);
        }
    }, 300);
}

function hidePostsLoadingIndicator() {
    // Отменяем показ индикатора если он еще не показан
    if (loadingIndicatorTimeout) {
        clearTimeout(loadingIndicatorTimeout);
        loadingIndicatorTimeout = null;
    }
    
    const indicator = document.getElementById('postsLoadingIndicator');
    if (indicator) {
        indicator.classList.remove('show');
        // Скрываем элемент после завершения анимации
        setTimeout(() => {
            indicator.style.display = 'none';
        }, 300);
    }
}

function openCommentsModal(postId) {
    currentCommentsPostId = postId;
    const modal = document.getElementById('commentsModal');
    const addForm = document.getElementById('addCommentFormModal');
    const authPrompt = document.getElementById('commentAuthPromptModal');
    
    modal.style.display = 'flex';
    
    if (currentUser) {
        addForm.style.display = 'block';
        authPrompt.style.display = 'none';
        
        const commentAvatar = document.getElementById('commentAvatarModal');
        if (commentAvatar) {
            commentAvatar.innerHTML = renderAvatar(currentUser, 32, false);
        }
    } else {
        addForm.style.display = 'none';
        authPrompt.style.display = 'block';
    }
    
    loadCommentsModal(postId);
    setupCommentFormModal();
}

function closeCommentsModal() {
    const modal = document.getElementById('commentsModal');
    modal.style.display = 'none';
    currentCommentsPostId = null;
}

function initCommentsModal() {
    const modal = document.getElementById('commentsModal');
    const closeBtn = document.getElementById('closeCommentsModal');
    
    if (closeBtn) {
        closeBtn.addEventListener('click', closeCommentsModal);
    }
    
    if (modal) {
        modal.addEventListener('click', function(e) {
            if (e.target === modal) {
                closeCommentsModal();
            }
        });
    }
    
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && modal.style.display === 'flex') {
            closeCommentsModal();
        }
    });
}

function setupCommentFormModal() {
    const textarea = document.getElementById('commentTextModal');
    const submitBtn = document.getElementById('submitCommentModal');
    
    if (textarea) {
        textarea.addEventListener('input', function() {
            const length = this.value.length;
            const counter = document.querySelector('.comment-counter');
            if (counter) {
                counter.textContent = `${length}/500`;
            }
            if (submitBtn) {
                submitBtn.disabled = length === 0 || length > 500;
            }
            
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        });
    }
}

async function submitCommentModal() {
    if (!currentCommentsPostId) return;
    
    const textarea = document.getElementById('commentTextModal');
    const text = textarea.value.trim();
    
    if (!text || !currentUser) return;
    
    try {
        const response = await fetch(`/api/posts/${currentCommentsPostId}/comments`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text })
        });
        
        const data = await response.json();
        if (data.success) {
            textarea.value = '';
            textarea.style.height = 'auto';
            
            updateCommentCountInList(currentCommentsPostId);
            
            // Добавляем новый комментарий с анимацией
            addNewCommentWithAnimationModal(data.comment);
            
            const counter = document.querySelector('.comment-counter');
            if (counter) counter.textContent = '0/500';
            document.getElementById('submitCommentModal').disabled = true;
        } else {
            console.error('Comment error:', data.error);
        }
    } catch (error) {
        console.error('Error submitting comment:', error);
    }
}

async function loadCommentsModal(postId) {
    const commentsList = document.getElementById('commentsListModal');
    
    try {
        const response = await fetch(`/api/posts/${postId}/comments`);
        const data = await response.json();
        
        if (data.success) {
            renderCommentsModal(commentsList, data.comments);
            updateCommentCountInList(postId, data.comments.length);
        } else {
            commentsList.innerHTML = '<div class="comments-error">Ошибка загрузки комментариев</div>';
        }
    } catch (error) {
        console.error('Error loading comments:', error);
        commentsList.innerHTML = '<div class="comments-error">Ошибка загрузки комментариев</div>';
    }
}

function renderCommentsModal(container, comments) {
    if (comments.length === 0) {
        container.innerHTML = '<div class="no-comments no-comments-appearing">🌟 Будь первым, кто оставит комментарий!</div>';
        // Убираем класс анимации после завершения
        setTimeout(() => {
            const noCommentsElement = container.querySelector('.no-comments');
            if (noCommentsElement) {
                noCommentsElement.classList.remove('no-comments-appearing');
            }
        }, 800);
        return;
    }
    
    // Отладочная информация
    console.log('Comments data:', comments);
    
    container.innerHTML = comments.map(comment => {
        // Отладочная информация для каждого комментария
        console.log('Comment:', comment.author, 'is_verified:', comment.is_verified);
        
        const verifyBadge = comment.is_verified ? '<img src="/static/icons/verify.png" alt="✓" style="width: 16px; height: 16px; margin-left: 4px; vertical-align: middle;">' : '';
        return `
        <div class="comment" data-comment-id="${comment.id}">
            <div class="comment-header">
                ${renderCommentAvatar(comment)}
                <div class="comment-author-info">
                    <span class="comment-author">${comment.author}${verifyBadge}</span>
                    <span class="comment-time" data-time="${comment.created_at}">${formatRelativeTime(comment.created_at)}</span>
                </div>
                ${comment.is_owner ? `
                <div class="comment-actions">
                    <button class="comment-delete-btn" onclick="deleteCommentModal('${comment.id}')" title="Удалить">×</button>
                </div>
                ` : ''}
            </div>
            <div class="comment-content">
                <p class="comment-text">${processLinksInText(comment.text)}</p>
            </div>
            
            <!-- Реакции на комментарий -->
            <div class="comment-reactions" id="comment-reactions-${comment.id}">
                <button class="comment-reaction-btn comment-like-btn ${comment.user_reaction === 'like' ? 'active' : ''}" data-comment-id="${comment.id}" data-reaction="like" aria-label="Лайк">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.5" fill="none"/>
                    </svg>
                    <span class="comment-like-count">${comment.reactions ? comment.reactions.likes : 0}</span>
                </button>
                <button class="comment-reaction-btn comment-dislike-btn ${comment.user_reaction === 'dislike' ? 'active' : ''}" data-comment-id="${comment.id}" data-reaction="dislike" aria-label="Дизлайк">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.5" fill="none"/>
                        <path d="M12 4.5L11.2 8.8L10.5 12L11.8 15.2L12 21.5M12 4.5L12.8 8.8L13.5 12L12.2 15.2L12 21.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <span class="comment-dislike-count">${comment.reactions ? comment.reactions.dislikes : 0}</span>
                </button>
            </div>
        </div>
    `;
    }).join('');
    
    // Настраиваем обработчики для реакций на комментарии
    setupCommentReactionHandlers();
}

function addNewCommentWithAnimationModal(comment) {
    const commentsList = document.getElementById('commentsListModal');
    
    if (!commentsList) {
        console.error('Comments list not found');
        return;
    }
    
    // Проверяем есть ли блок "no-comments"
    const noCommentsBlock = commentsList.querySelector('.no-comments');
    if (noCommentsBlock) {
        // Добавляем класс для анимации исчезновения
        noCommentsBlock.classList.add('no-comments-disappearing');
        
        // Ждем завершения анимации исчезновения, затем показываем комментарий
        setTimeout(() => {
            noCommentsBlock.remove();
            
            // Теперь добавляем новый комментарий
            addCommentElementModal(comment, commentsList);
        }, 400); // Время анимации исчезновения
        
        return;
    }
    
    // Удаляем загрузочное сообщение если есть
    const loadingBlock = commentsList.querySelector('.comments-loading');
    if (loadingBlock) {
        loadingBlock.remove();
    }
    
    // Добавляем комментарий сразу, если нет блока "no-comments"
    addCommentElementModal(comment, commentsList);
}

function addCommentElementModal(comment, commentsList) {
    // Галочка верификации для верифицированных пользователей
    const verifyBadge = comment.is_verified ? '<img src="/static/icons/verify.png" alt="✓" style="width: 16px; height: 16px; margin-left: 4px; vertical-align: middle;">' : '';
    
    // Создаем новый комментарий
    const commentHtml = `
        <div class="comment" data-comment-id="${comment.id}">
            <div class="comment-header">
                ${renderCommentAvatar(comment)}
                <div class="comment-author-info">
                    <span class="comment-author">${comment.author}${verifyBadge}</span>
                    <span class="comment-time" data-time="${comment.created_at}">${formatRelativeTime(comment.created_at)}</span>
                </div>
                ${comment.is_owner ? `
                <div class="comment-actions">
                    <button class="comment-delete-btn" onclick="deleteCommentModal('${comment.id}')" title="Удалить">×</button>
                </div>
                ` : ''}
            </div>
            <div class="comment-content">
                <p class="comment-text">${processLinksInText(comment.text)}</p>
            </div>
            
            <!-- Реакции на комментарий -->
            <div class="comment-reactions" id="comment-reactions-${comment.id}">
                <button class="comment-reaction-btn comment-like-btn ${comment.user_reaction === 'like' ? 'active' : ''}" data-comment-id="${comment.id}" data-reaction="like" aria-label="Лайк">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.5" fill="none"/>
                    </svg>
                    <span class="comment-like-count">${comment.reactions ? comment.reactions.likes : 0}</span>
                </button>
                <button class="comment-reaction-btn comment-dislike-btn ${comment.user_reaction === 'dislike' ? 'active' : ''}" data-comment-id="${comment.id}" data-reaction="dislike" aria-label="Дизлайк">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.5" fill="none"/>
                        <path d="M12 4.5L11.2 8.8L10.5 12L11.8 15.2L12 21.5M12 4.5L12.8 8.8L13.5 12L12.2 15.2L12 21.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <span class="comment-dislike-count">${comment.reactions ? comment.reactions.dislikes : 0}</span>
                </button>
            </div>
        </div>
    `;
    
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = commentHtml;
    const newCommentElement = tempDiv.firstElementChild;
    
    if (!newCommentElement) {
        console.error('Failed to create comment element');
        return;
    }
    
    // Добавляем класс для анимации появления
    newCommentElement.classList.add('comment-appearing');
    
    // Добавляем в список
    commentsList.appendChild(newCommentElement);
    
    // Настраиваем обработчики реакций для нового комментария
    setupCommentReactionHandlers();
    
    // Убираем класс анимации после завершения
    setTimeout(() => {
        newCommentElement.classList.remove('comment-appearing');
    }, 600);
}

function renderCommentAvatar(comment) {
    if (comment.avatar_type === 'image' && comment.avatar_value) {
        return `<img class="comment-avatar clickable-avatar" src="${comment.avatar_value}" alt="User" data-user-id="${comment.user_id}" onclick="openUserProfile(${comment.user_id})" title="Открыть профиль пользователя" style="cursor: pointer;">`;
    } else if (comment.avatar_type === 'color' && comment.avatar_value) {
        const letter = comment.author[0].toUpperCase();
        return `<div class="comment-avatar letter-avatar clickable-avatar" style="background: ${comment.avatar_value}; width:32px; height:32px; line-height:32px; font-size:16px; cursor: pointer;" data-user-id="${comment.user_id}" onclick="openUserProfile(${comment.user_id})" title="Открыть профиль пользователя">${letter}</div>`;
    } else {
        const letter = comment.author[0].toUpperCase();
        return `<div class="comment-avatar letter-avatar clickable-avatar" style="background: linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 100%); width:32px; height:32px; line-height:32px; font-size:16px; cursor: pointer;" data-user-id="${comment.user_id}" onclick="openUserProfile(${comment.user_id})" title="Открыть профиль пользователя">${letter}</div>`;
    }
}

function updateCommentCountInList(postId, count = null) {
    const commentBtn = document.getElementById(`comment-btn-${postId}`);
    if (commentBtn) {
        const countSpan = commentBtn.querySelector('.comment-count');
        if (count !== null) {
            countSpan.textContent = count;
        } else {
            const currentCount = parseInt(countSpan.textContent) || 0;
            countSpan.textContent = currentCount + 1;
        }
    }
}

function deleteCommentModal(commentId) {
    // Проверяем что ID передан корректно
    if (!commentId) {
        console.error('Invalid comment ID:', commentId);
        alert('Ошибка: неверный ID комментария');
        return;
    }
    
    commentToDelete = commentId;
    showDeleteCommentModal();
}

function showDeleteCommentModal() {
    const modal = document.getElementById('deleteCommentModal');
    if (modal) {
        modal.classList.add('show');
    } else {
        console.error('Delete comment modal not found!');
    }
}

function hideDeleteCommentModal() {
    const modal = document.getElementById('deleteCommentModal');
    modal.classList.remove('show');
    // Даём немного времени для анимации скрытия
    setTimeout(() => {
        commentToDelete = null;
    }, 300);
}

async function confirmDeleteComment() {
    if (!commentToDelete) return;

    // Сохраняем значение в локальную переменную ДО скрытия модального окна
    const commentId = commentToDelete;

    hideDeleteCommentModal();

    // Анимация удаления комментария
    const commentElement = document.querySelector(`[data-comment-id="${commentId}"]`);
    if (commentElement) {
        commentElement.classList.add('comment-deleting');
        
        // Ждем завершения анимации перед удалением
        setTimeout(async () => {
            try {
                const response = await fetch(`/api/comments/${commentId}`, {
                    method: 'DELETE',
                    credentials: 'include'
                });
                
                const data = await response.json();
                if (data.success) {
                    // Плавно удаляем элемент из DOM
                    commentElement.style.animation = 'slideOutRight 0.3s ease-out forwards';
                    setTimeout(() => {
                        commentElement.remove();
                        
                        // Обновляем счетчик комментариев
                        if (currentCommentsPostId) {
                            const commentBtn = document.getElementById(`comment-btn-${currentCommentsPostId}`);
                            if (commentBtn) {
                                const countSpan = commentBtn.querySelector('.comment-count');
                                const currentCount = parseInt(countSpan.textContent) || 0;
                                const newCount = Math.max(0, currentCount - 1);
                                countSpan.textContent = newCount;
                            }
                        }
                        
                        // Проверяем, был ли удален последний комментарий
                        const commentsList = document.getElementById('commentsListModal');
                        const remainingComments = commentsList.querySelectorAll('.comment');
                        if (remainingComments.length === 0) {
                            // Показываем no-comments с анимацией
                            setTimeout(() => {
                                commentsList.innerHTML = '<div class="no-comments no-comments-appearing">🌟 Будь первым, кто оставит комментарий!</div>';
                                setTimeout(() => {
                                    const noCommentsElement = commentsList.querySelector('.no-comments');
                                    if (noCommentsElement) {
                                        noCommentsElement.classList.remove('no-comments-appearing');
                                    }
                                }, 800);
                            }, 100);
                        }
                    }, 300);
                } else {
                    // Если удаление не удалось, убираем класс анимации
                    commentElement.classList.remove('comment-deleting');
                    console.error('Failed to delete comment:', data.error || 'Unknown error');
                }
            } catch (error) {
                console.error('Error deleting comment:', error);
                commentElement.classList.remove('comment-deleting');
                alert('Ошибка при удалении комментария');
            }
        }, 500); // Время анимации перед удалением
    }
}

function initDeleteCommentModal() {
    const modal = document.getElementById('deleteCommentModal');
    const cancelBtn = document.getElementById('cancelDeleteCommentBtn');
    const confirmBtn = document.getElementById('confirmDeleteCommentBtn');

    // Обработчики для кнопок
    if (cancelBtn) {
        cancelBtn.addEventListener('click', hideDeleteCommentModal);
    }
    
    if (confirmBtn) {
        confirmBtn.addEventListener('click', confirmDeleteComment);
    }

    // Закрытие по клику вне модального окна
    if (modal) {
        modal.addEventListener('click', function(e) {
            if (e.target === modal) {
                hideDeleteCommentModal();
            }
        });
    }

    // Закрытие по Escape
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && modal.classList.contains('show')) {
            hideDeleteCommentModal();
        }
    });
}

function setupCommentReactionHandlers() {
    const reactionBtns = document.querySelectorAll('.comment-reaction-btn');
    
    reactionBtns.forEach(btn => {
        btn.addEventListener('click', async function(e) {
            e.stopPropagation();
            
            if (!currentUser) {
                showAuthPromptModal();
                return;
            }
            
            const commentId = btn.getAttribute('data-comment-id');
            const reaction = btn.getAttribute('data-reaction');
            
            await handleCommentReaction(commentId, reaction, btn);
        });
    });
}

async function handleCommentReaction(commentId, reaction, btn) {
    if (!commentId || !reaction) return;
    btn.disabled = true;
    
    try {
        const url = `/api/comments/${commentId}/${reaction}`;
        const response = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' }
        });
        
        const data = await response.json();
        if (data.success && data.reactions) {
            updateCommentReactionsUI(commentId, data.reactions, data.user_reaction);
        } else if (data.error) {
            console.error('Comment reaction error:', data.error);
        }
    } catch (error) {
        console.error('Error sending comment reaction:', error);
    } finally {
        btn.disabled = false;
    }
}

function updateCommentReactionsUI(commentId, reactions, userReaction) {
    const reactionsDiv = document.getElementById(`comment-reactions-${commentId}`);
    if (!reactionsDiv) return;
    
    const likeBtn = reactionsDiv.querySelector('.comment-like-btn');
    const dislikeBtn = reactionsDiv.querySelector('.comment-dislike-btn');
    
    if (likeBtn) {
        likeBtn.querySelector('.comment-like-count').textContent = reactions.likes || 0;
        likeBtn.classList.toggle('active', userReaction === 'like');
    }
    if (dislikeBtn) {
        dislikeBtn.querySelector('.comment-dislike-count').textContent = reactions.dislikes || 0;
        dislikeBtn.classList.toggle('active', userReaction === 'dislike');
    }
}

// Функции для инлайн-секции комментариев
function setupCommentsSection() {
    const commentsList = document.getElementById('commentsList');
    if (commentsList && postData) {
        loadCommentsSection(postData.id);
        setupCommentFormSection();
    }
}

function setupCommentFormSection() {
    const textarea = document.getElementById('commentText');
    const submitBtn = document.getElementById('submitComment');
    const counter = document.querySelector('.comment-counter');
    
    if (!textarea || !submitBtn) return;
    
    textarea.addEventListener('input', function() {
        const length = textarea.value.length;
        if (counter) counter.textContent = `${length}/500`;
        submitBtn.disabled = length === 0 || length > 500;
    });
    
    textarea.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!submitBtn.disabled) {
                submitCommentSection();
            }
        }
    });
}

async function submitCommentSection() {
    const textarea = document.getElementById('commentText');
    const submitBtn = document.getElementById('submitComment');
    
    if (!textarea || !postData) return;
    
    const text = textarea.value.trim();
    if (!text) return;
    
    submitBtn.disabled = true;
    
    try {
        const response = await fetch(`/api/posts/${postData.id}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ text })
        });
        
        const data = await response.json();
        
        if (data.success) {
            textarea.value = '';
            const counter = document.querySelector('.comment-counter');
            if (counter) counter.textContent = '0/500';
            submitBtn.disabled = true;
            loadCommentsSection(postData.id);
        } else {
            console.error('Comment error:', data.error);
        }
    } catch (error) {
        console.error('Error submitting comment:', error);
    } finally {
        submitBtn.disabled = false;
    }
}

async function loadCommentsSection(postId) {
    const commentsList = document.getElementById('commentsList');
    if (!commentsList) return;
    
    try {
        const response = await fetch(`/api/posts/${postId}/comments`);
        const data = await response.json();
        
        if (data.success) {
            renderCommentsSection(commentsList, data.comments);
            updateCommentsCount(data.comments.length);
        } else {
            commentsList.innerHTML = '<div class="comments-error">Ошибка загрузки комментариев</div>';
        }
    } catch (error) {
        console.error('Error loading comments:', error);
        commentsList.innerHTML = '<div class="comments-error">Ошибка загрузки комментариев</div>';
    }
}

function renderCommentsSection(container, comments) {
    if (comments.length === 0) {
        container.innerHTML = '<div class="no-comments">🌟 Будь первым, кто оставит комментарий!</div>';
        return;
    }
    
    container.innerHTML = comments.map(comment => {
        const verifyBadge = comment.is_verified ? '<img src="/static/icons/verify.png" alt="✓" style="width: 16px; height: 16px; margin-left: 4px; vertical-align: middle;">' : '';
        return `
        <div class="comment" data-comment-id="${comment.id}">
            <div class="comment-header">
                ${renderCommentAvatar(comment)}
                <div class="comment-author-info">
                    <span class="comment-author">${comment.author}${verifyBadge}</span>
                    <span class="comment-time" data-time="${comment.created_at}">${formatRelativeTime(comment.created_at)}</span>
                </div>
                ${comment.is_owner ? `
                <div class="comment-actions">
                    <button class="comment-delete-btn" onclick="deleteCommentSection('${comment.id}')" title="Удалить">×</button>
                </div>
                ` : ''}
            </div>
            <div class="comment-content">
                <p class="comment-text">${processLinksInText(comment.text)}</p>
            </div>
            
            <!-- Реакции на комментарий -->
            <div class="comment-reactions" id="comment-reactions-${comment.id}">
                <button class="comment-reaction-btn comment-like-btn ${comment.user_reaction === 'like' ? 'active' : ''}" data-comment-id="${comment.id}" data-reaction="like" aria-label="Лайк">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.5" fill="none"/>
                    </svg>
                    <span class="comment-like-count">${comment.reactions ? comment.reactions.likes : 0}</span>
                </button>
                <button class="comment-reaction-btn comment-dislike-btn ${comment.user_reaction === 'dislike' ? 'active' : ''}" data-comment-id="${comment.id}" data-reaction="dislike" aria-label="Дизлайк">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" stroke="currentColor" stroke-width="1.5" fill="none"/>
                        <path d="M12 4.5L11.2 8.8L10.5 12L11.8 15.2L12 21.5M12 4.5L12.8 8.8L13.5 12L12.2 15.2L12 21.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <span class="comment-dislike-count">${comment.reactions ? comment.reactions.dislikes : 0}</span>
                </button>
            </div>
        </div>
    `;
    }).join('');
    
    // Настраиваем обработчики для реакций на комментарии
    setupCommentReactionHandlersSection();
}

function setupCommentReactionHandlersSection() {
    const reactionBtns = document.querySelectorAll('#commentsList .comment-reaction-btn');
    
    reactionBtns.forEach(btn => {
        btn.addEventListener('click', async function(e) {
            e.stopPropagation();
            
            if (!currentUser) {
                showAuthPromptModal();
                return;
            }
            
            const commentId = btn.getAttribute('data-comment-id');
            const reaction = btn.getAttribute('data-reaction');
            
            await handleCommentReaction(commentId, reaction, btn);
        });
    });
}

function updateCommentsCount(count) {
    const commentsCountEl = document.querySelector('.comments-count');
    if (commentsCountEl) {
        commentsCountEl.textContent = count;
    }
}

async function deleteCommentSection(commentId) {
    if (!confirm('Удалить комментарий?')) return;
    
    try {
        const response = await fetch(`/api/comments/${commentId}`, {
            method: 'DELETE',
            credentials: 'include'
        });
        
        const data = await response.json();
        if (data.success) {
            loadCommentsSection(postData.id);
        }
    } catch (error) {
        console.error('Error deleting comment:', error);
    }
}

// Функции для обработки ссылок в постах
function processLinksInText(text) {
    // Надежное регулярное выражение для поиска ссылок
    const urlRegex = /(https?:\/\/)?(?:www\.)?[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}(:[0-9]+)?(\/[^\s<>"'\[\](){}]*)?(\?[^\s<>"'\[\](){}]*)?(\#[^\s<>"'\[\](){}]*)?/gi;
    
    return text.replace(urlRegex, function(match, offset, string) {
        // Очистка от завершающих символов пунктуации
        let cleanMatch = match.replace(/[.,;:!?]+$/, '');
        
        // Дополнительная проверка на скобки и кавычки в конце
        cleanMatch = cleanMatch.replace(/[\)\]}>]+$/, '');
        
        // Проверяем минимальную длину и наличие точки
        if (cleanMatch.length < 4 || !cleanMatch.includes('.')) {
            return match;
        }
        
        // Экранируем кавычки для HTML атрибутов
        const escapedUrl = cleanMatch.replace(/'/g, '&#39;').replace(/"/g, '&quot;');
        
        // Определяем полный URL
        const fullUrl = cleanMatch.startsWith('http') ? cleanMatch : 'https://' + cleanMatch;
        
        // Определяем отображаемый текст
        const displayUrl = cleanMatch.length > 50 ? cleanMatch.substring(0, 47) + '...' : cleanMatch;
        
        return `<span class="post-link" data-url="${fullUrl}" onclick="showLinkWarning('${escapedUrl}')">${displayUrl}</span>`;
    });
}

function showLinkWarning(url) {
    const modal = document.getElementById('linkWarningModal');
    const urlElement = document.getElementById('linkWarningUrl');
    
    if (modal && urlElement) {
        urlElement.textContent = url;
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        
        // Сохраняем URL для дальнейшего использования
        modal.setAttribute('data-pending-url', url);
    }
}

function hideLinkWarning() {
    const modal = document.getElementById('linkWarningModal');
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = '';
        modal.removeAttribute('data-pending-url');
    }
}

function openExternalLink() {
    const modal = document.getElementById('linkWarningModal');
    const url = modal ? modal.getAttribute('data-pending-url') : null;
    
    if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
        hideLinkWarning();
    }
}

function initLinkWarningModal() {
    const modal = document.getElementById('linkWarningModal');
    const closeBtn = document.getElementById('linkWarningClose');
    const cancelBtn = document.getElementById('linkWarningCancel');
    const continueBtn = document.getElementById('linkWarningContinue');
    
    if (!modal) return;
    
    // Закрытие модального окна
    [closeBtn, cancelBtn].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', hideLinkWarning);
        }
    });
    
    // Продолжить переход
    if (continueBtn) {
        continueBtn.addEventListener('click', openExternalLink);
    }
    
    // Закрытие по клику вне модального окна
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            hideLinkWarning();
        }
    });
    
    // Закрытие по ESC
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && modal.style.display === 'flex') {
            hideLinkWarning();
        }
    });
}



// Функция для улучшения touch-взаимодействий
function initTouchImprovements() {
    // Предотвращаем двойной зум при быстром тапе на iOS
    let lastTouchEnd = 0;
    document.addEventListener('touchend', function (event) {
        const now = (new Date()).getTime();
        if (now - lastTouchEnd <= 300) {
            event.preventDefault();
        }
        lastTouchEnd = now;
    }, false);
    
    // Улучшаем обработку скролла на iOS
    document.addEventListener('touchmove', function(e) {
        // Разрешаем скролл только в scrollable контейнерах
        const scrollableElements = ['#posts', '.main-content', '.sidebar', '.post-images'];
        let isScrollable = false;
        
        for (let element of scrollableElements) {
            const container = document.querySelector(element);
            if (container && container.contains(e.target)) {
                isScrollable = true;
                break;
            }
        }
        
        // Если скролл происходит не в разрешенной области, предотвращаем
        if (!isScrollable) {
            const target = e.target.closest('.scrollable, #posts, .main-content, .sidebar, .post-images');
            if (!target) {
                // Не блокируем скролл если это текстовое поле или другой интерактивный элемент
                const interactiveElements = ['INPUT', 'TEXTAREA', 'SELECT'];
                if (!interactiveElements.includes(e.target.tagName)) {
                    // Не блокируем, просто помечаем что это может быть скролл
                    e.target.setAttribute('data-scrolling', 'true');
                    setTimeout(() => {
                        e.target.removeAttribute('data-scrolling');
                    }, 100);
                }
            }
        }
    }, { passive: true });
}

// Функция для открытия профиля пользователя
async function openUserProfile(userId) {
    try {
        const response = await fetch(`/api/users/${userId}/profile`, {
            method: 'GET',
            credentials: 'include'
        });
        
        const data = await response.json();
        
        if (data.success && data.username) {
            window.location.href = `/profile/@${data.username}`;
        } else {
            console.error('Ошибка получения профиля пользователя:', data.error);
        }
    } catch (error) {
        console.error('Ошибка при получении профиля пользователя:', error);
    }
}

// Убедимся, что модальное окно инициализировано
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
        initShareModal();
        initCommentsModal();
        initLinkWarningModal();
        initTouchImprovements();
    });
} else {
    initShareModal();
    initCommentsModal();
    initLinkWarningModal();
    initTouchImprovements();
}

// Функция переключения меню уведомлений
function toggleNotificationsMenu() {
    const menu = document.getElementById('notificationsDropdownMenu');
    if (!notificationsMenuVisible) {
        // Загружаем уведомления при открытии меню
        loadNotifications();
        menu.style.display = 'flex';
        notificationsMenuVisible = true;
    } else {
        menu.style.display = 'none';
        notificationsMenuVisible = false;
    }
}

// Загрузка уведомлений с сервера
function loadNotifications() {
    if (!currentUser) return;
    
    fetch('/api/notifications?limit=20&offset=0&include_read=true')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayNotifications(data.notifications);
                updateNotificationsBadge(data.unread_count);
            } else {
                console.error('Ошибка загрузки уведомлений:', data.error);
            }
        })
        .catch(error => {
            console.error('Ошибка при запросе уведомлений:', error);
        });
}

// Отображение уведомлений в меню
function displayNotifications(notifications) {
    const notificationsList = document.getElementById('notificationsList');
    
    if (!notifications || notifications.length === 0) {
        notificationsList.innerHTML = `
            <div class="empty-notifications">
                <p>У вас нет уведомлений</p>
            </div>
        `;
        return;
    }
    
    // Очищаем список уведомлений
    notificationsList.innerHTML = '';
    
    // Добавляем каждое уведомление
    notifications.forEach(notification => {
        // Создаем аватар отправителя
        let avatarHtml = '';
        if (notification.sender) {
            if (notification.sender.avatar_type === 'image') {
                avatarHtml = `<img src="${notification.sender.avatar_value}" alt="${notification.sender.username}">`;
            } else {
                avatarHtml = `<div style="width: 100%; height: 100%; background-color: ${notification.sender.avatar_value}; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold;">${notification.sender.first_name.charAt(0)}</div>`;
            }
        } else {
            // Аватар по умолчанию для системных уведомлений
            avatarHtml = `<div style="width: 100%; height: 100%; background-color: #4ECDC4; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold;">K</div>`;
        }
        
        // Форматируем время
        const time = formatNotificationTime(notification.created_at);
        
        // Определяем класс для непрочитанных уведомлений
        const unreadClass = notification.is_read ? '' : 'unread';
        
        // Создаем HTML для уведомления
        const notificationHtml = `
            <div class="notification-item ${unreadClass}" data-id="${notification.id}" data-type="${notification.type}" data-entity="${notification.entity_id || ''}">
                <div class="notification-avatar">${avatarHtml}</div>
                <div class="notification-content" onclick="handleNotificationClick(${notification.id}, '${notification.type}', '${notification.entity_id || ''}')">
                    <p class="notification-text">${notification.content}</p>
                    <span class="notification-time">${time}</span>
                </div>
                <button class="notification-close" onclick="deleteNotification(event, ${notification.id})">×</button>
            </div>
        `;
        
        // Добавляем уведомление в список
        notificationsList.insertAdjacentHTML('beforeend', notificationHtml);
    });
}

// Форматирование времени для уведомлений
function formatNotificationTime(timestamp) {
    if (!timestamp) return '';
    
    try {
        // Парсим UTC время правильно
        const utcTime = new Date(timestamp.replace(' ', 'T') + 'Z');
        const now = new Date();
        const diffMs = now - utcTime;
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);
        const diffWeek = Math.floor(diffDay / 7);
        const diffMonth = Math.floor(diffDay / 30);
        const diffYear = Math.floor(diffDay / 365);

        if (diffSec < 10) {
            return 'только что';
        } else if (diffSec < 60) {
            return `${diffSec} ${pluralize(diffSec, 'секунда', 'секунды', 'секунд')} назад`;
        } else if (diffMin < 60) {
            return `${diffMin} ${pluralize(diffMin, 'минута', 'минуты', 'минут')} назад`;
        } else if (diffHour < 24) {
            return `${diffHour} ${pluralize(diffHour, 'час', 'часа', 'часов')} назад`;
        } else if (diffDay < 7) {
            return `${diffDay} ${pluralize(diffDay, 'день', 'дня', 'дней')} назад`;
        } else if (diffWeek < 5) {
            return `${diffWeek} ${pluralize(diffWeek, 'неделя', 'недели', 'недель')} назад`;
        } else if (diffMonth < 12) {
            return `${diffMonth} ${pluralize(diffMonth, 'месяц', 'месяца', 'месяцев')} назад`;
        } else {
            return `${diffYear} ${pluralize(diffYear, 'год', 'года', 'лет')} назад`;
        }
    } catch (error) {
        console.error('Error formatting notification time:', error);
        return 'давно';
    }
}

// Обновление счетчика непрочитанных уведомлений
function updateNotificationsBadge(count) {
    const badge = document.getElementById('notificationsBadge');
    if (!badge) return;
    
    unreadNotificationsCount = count || 0;
    
    if (unreadNotificationsCount > 0) {
        badge.textContent = unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }
}

// Обработка клика по уведомлению
function handleNotificationClick(id, type, entityId) {
    // Отмечаем уведомление как прочитанное
    markNotificationAsRead(id);
    
    // Перенаправление в зависимости от типа уведомления
    if (entityId) {
        if (type === 'like' || type === 'comment') {
            // Для лайков и комментариев переходим к посту
            window.location.href = `/posts/${entityId}`;
        } else if (type === 'follow') {
            // Для подписок находим пользователя из содержимого уведомления
            const text = document.querySelector(`.notification-item[data-id="${id}"] .notification-text`).textContent;
            // Ищем @username в тексте
            const match = text.match(/@([a-zA-Z0-9_]+)/);
            if (match && match[1]) {
                window.location.href = `/profile/@${match[1]}`;
            }
        }
    }
    
    // Закрываем меню уведомлений
    document.getElementById('notificationsDropdownMenu').style.display = 'none';
    notificationsMenuVisible = false;
}

// Отметить уведомление как прочитанное
function markNotificationAsRead(id) {
    fetch(`/api/notifications/${id}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Обновляем UI
            const notification = document.querySelector(`.notification-item[data-id="${id}"]`);
            if (notification) {
                notification.classList.remove('unread');
            }
            
            // Обновляем счетчик непрочитанных уведомлений
            checkNotifications();
        }
    })
    .catch(error => {
        console.error('Ошибка при отметке уведомления как прочитанное:', error);
    });
}

// Отметить все уведомления как прочитанные
function markAllNotificationsAsRead() {
    fetch('/api/notifications/read-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Обновляем UI - убираем класс unread со всех уведомлений
            document.querySelectorAll('.notification-item.unread').forEach(item => {
                item.classList.remove('unread');
            });
            
            // Обновляем счетчик
            updateNotificationsBadge(0);
        }
    })
    .catch(error => {
        console.error('Ошибка при отметке всех уведомлений как прочитанные:', error);
    });
}

// Удалить уведомление
function deleteNotification(event, id) {
    // Предотвращаем распространение события клика
    event.stopPropagation();
    
    fetch(`/api/notifications/${id}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Удаляем уведомление из UI с анимацией
            const notification = document.querySelector(`.notification-item[data-id="${id}"]`);
            if (notification) {
                notification.style.height = notification.offsetHeight + 'px';
                notification.style.opacity = '0';
                notification.style.transform = 'translateX(30px)';
                notification.style.overflow = 'hidden';
                notification.style.transition = 'all 0.3s ease';
                
                setTimeout(() => {
                    notification.style.height = '0';
                    notification.style.padding = '0';
                    notification.style.margin = '0';
                    
                    setTimeout(() => {
                        notification.remove();
                        
                        // Если больше нет уведомлений, показываем заглушку
                        if (document.querySelectorAll('.notification-item').length === 0) {
                            document.getElementById('notificationsList').innerHTML = `
                                <div class="empty-notifications">
                                    <p>У вас нет уведомлений</p>
                                </div>
                            `;
                        }
                    }, 300);
                }, 300);
            }
            
            // Обновляем счетчик непрочитанных уведомлений
            checkNotifications();
        }
    })
    .catch(error => {
        console.error('Ошибка при удалении уведомления:', error);
    });
}

// Удалить все уведомления
function clearAllNotifications() {
    fetch('/api/notifications', {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Очищаем список уведомлений в UI
            document.getElementById('notificationsList').innerHTML = `
                <div class="empty-notifications">
                    <p>У вас нет уведомлений</p>
                </div>
            `;
            
            // Обновляем счетчик
            updateNotificationsBadge(0);
        }
    })
    .catch(error => {
        console.error('Ошибка при удалении всех уведомлений:', error);
    });
}

// Проверка наличия новых уведомлений
function checkNotifications() {
    if (!currentUser) return;
    
    // Используем WebSocket для получения актуального количества уведомлений
    // HTTP запрос оставляем как fallback на случай проблем с WebSocket
    if (typeof socket !== 'undefined' && socket && socket.connected) {
        // WebSocket соединение активно, счетчик обновляется автоматически
        console.log('WebSocket активен, счетчик уведомлений обновляется в реальном времени');
    } else {
        // Fallback на HTTP запрос если WebSocket недоступен
    fetch('/api/notifications/count')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                updateNotificationsBadge(data.unread_count);
            }
        })
        .catch(error => {
            console.error('Ошибка при проверке уведомлений:', error);
        });
    }
}

// Запуск периодической проверки уведомлений
function startNotificationChecks() {
    if (notificationsRefreshInterval) {
        clearInterval(notificationsRefreshInterval);
    }
    
    // Начальная проверка
    checkNotifications();
    
    // Проверка каждые 5 минут (WebSocket обновляет в реальном времени)
    // Увеличиваем интервал, так как WebSocket обеспечивает мгновенные обновления
    notificationsRefreshInterval = setInterval(checkNotifications, 300000); // 5 минут
}

// Остановка периодической проверки уведомлений
function stopNotificationChecks() {
    if (notificationsRefreshInterval) {
        clearInterval(notificationsRefreshInterval);
        notificationsRefreshInterval = null;
    }
}

// Функции для работы с центром уведомлений
let notificationsDropdown = document.getElementById('notificationsDropdownMenu');
let notificationsBtn = document.getElementById('notificationsBtn');
let notificationsBadge = document.getElementById('notificationsBadge');
let notificationsList = document.getElementById('notificationsList');
let markAllReadBtn = document.getElementById('markAllReadBtn');
let clearAllNotificationsBtn = document.getElementById('clearAllNotificationsBtn');
let notificationsFilters = document.getElementById('notificationsFilters');

// Интервал для обновления счетчика уведомлений (30 секунд)
const NOTIFICATIONS_CHECK_INTERVAL = 30 * 1000;
let notificationsInterval = null;
let currentNotificationsFilter = 'all'; // 'all' или 'unread'
let cachedNotifications = []; // Кэш уведомлений

// Обработчик клика по кнопке уведомлений
function toggleNotificationsMenu() {
    if (notificationsDropdown.style.display === 'flex') {
        notificationsDropdown.style.display = 'none';
    } else {
        notificationsDropdown.style.display = 'flex';
        fetchNotifications();
    }
}

// Закрытие меню уведомлений при клике вне него
document.addEventListener('click', function(event) {
    if (notificationsDropdown.style.display === 'flex' && 
        !notificationsDropdown.contains(event.target) && 
        !notificationsBtn.contains(event.target)) {
        notificationsDropdown.style.display = 'none';
    }
});

// Инициализация фильтров
function initNotificationFilters() {
    if (notificationsFilters) {
        const filterButtons = notificationsFilters.querySelectorAll('.filter-btn');
        filterButtons.forEach(btn => {
            btn.addEventListener('click', function() {
                // Убираем активный класс у всех кнопок
                filterButtons.forEach(b => b.classList.remove('active'));
                
                // Добавляем активный класс текущей кнопке
                this.classList.add('active');
                
                // Устанавливаем текущий фильтр
                currentNotificationsFilter = this.dataset.filter;
                
                // Применяем фильтр к уже загруженным уведомлениям
                renderNotifications(cachedNotifications);
            });
        });
    }
}

// Получение уведомлений с сервера
function fetchNotifications() {
    // Показываем индикатор загрузки
    notificationsList.innerHTML = `
        <div class="notifications-loading">
            Загрузка уведомлений
            <span class="dot-flashing"></span>
        </div>
    `;
    
    fetch('/api/notifications?include_read=true')
        .then(response => {
            if (!response.ok) throw new Error('Ошибка загрузки уведомлений');
            return response.json();
        })
        .then(data => {
            if (data.success) {
                // Сохраняем в кэше все уведомления
                cachedNotifications = data.notifications;
                
                // Отображаем в соответствии с текущим фильтром
                renderNotifications(cachedNotifications);
                updateNotificationBadge(data.unread_count);
            }
        })
        .catch(error => {
            console.error('Ошибка при загрузке уведомлений:', error);
            notificationsList.innerHTML = `
                <div class="empty-notifications">
                    <div class="empty-icon">⚠️</div>
                    <p>Не удалось загрузить уведомления</p>
                </div>
            `;
        });
}

// Получение только количества непрочитанных уведомлений
function fetchNotificationCount() {
    // Используем WebSocket для получения актуального количества уведомлений
    if (typeof socket !== 'undefined' && socket && socket.connected) {
        // WebSocket соединение активно, счетчик обновляется автоматически
        console.log('WebSocket активен, счетчик уведомлений обновляется в реальном времени');
        return;
    }
    
    // Fallback на HTTP запрос если WebSocket недоступен
    fetch('/api/notifications/count')
        .then(response => {
            if (!response.ok) throw new Error('Ошибка загрузки счетчика уведомлений');
            return response.json();
        })
        .then(data => {
            if (data.success) {
                updateNotificationBadge(data.unread_count);
            }
        })
        .catch(error => {
            console.error('Ошибка при загрузке счетчика уведомлений:', error);
        });
}

// Обновление значка с количеством уведомлений
function updateNotificationBadge(count) {
    const notificationsBadge = document.getElementById('notificationsBadge');
    if (!notificationsBadge) return;
    
    if (count > 0) {
        notificationsBadge.textContent = count > 99 ? '99+' : count;
        notificationsBadge.style.display = 'flex';
    } else {
        notificationsBadge.style.display = 'none';
    }
}

// Группировка уведомлений по дате
function groupNotificationsByDate(notifications) {
    // Объект для хранения групп
    const groups = {};
    
    notifications.forEach(notification => {
        const date = new Date(notification.created_at);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        
        let dateKey;
        
        // Определяем ключ для группировки
        if (date.toDateString() === today.toDateString()) {
            dateKey = 'Сегодня';
        } else if (date.toDateString() === yesterday.toDateString()) {
            dateKey = 'Вчера';
        } else {
            // Форматируем дату: день, месяц, год
            dateKey = date.toLocaleDateString('ru-RU', { 
                day: 'numeric', 
                month: 'long',
                year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
            });
        }
        
        // Создаем группу, если её ещё нет
        if (!groups[dateKey]) {
            groups[dateKey] = [];
        }
        
        // Добавляем уведомление в группу
        groups[dateKey].push(notification);
    });
    
    return groups;
}

// Перевод типа уведомления на русский язык
function getNotificationTypeName(type) {
    const types = {
        'new_follower': 'Новый подписчик',
        'new_like': 'Новый лайк',
        'new_comment': 'Новый комментарий',
        'comment_like': 'Лайк комментария',
        'verification': 'Верификация',
        'unverification': 'Отмена верификации'
    };
    
    return types[type] || 'Уведомление';
}

// Отображение списка уведомлений
function renderNotifications(notifications) {
    if (!notifications || notifications.length === 0) {
        notificationsList.innerHTML = `
            <div class="empty-notifications">
                <div class="empty-icon">🔔</div>
                <p>У вас нет уведомлений</p>
            </div>
        `;
        return;
    }
    
    // Фильтруем уведомления в соответствии с текущим фильтром
    let filteredNotifications = notifications;
    if (currentNotificationsFilter === 'unread') {
        filteredNotifications = notifications.filter(n => !n.is_read);
    }
    
    // Проверяем, остались ли уведомления после фильтрации
    if (filteredNotifications.length === 0) {
        notificationsList.innerHTML = `
            <div class="empty-notifications">
                <div class="empty-icon">👍</div>
                <p>Нет ${currentNotificationsFilter === 'unread' ? 'непрочитанных' : ''} уведомлений</p>
            </div>
        `;
        return;
    }
    
    // Группируем уведомления по дате
    const groupedNotifications = groupNotificationsByDate(filteredNotifications);
    
    // Очищаем список
    notificationsList.innerHTML = '';
    
    // Отображаем группы по порядку (сначала новые)
    const dateKeys = Object.keys(groupedNotifications);
    // Сортируем даты: Сегодня, Вчера, затем остальные в обратном хронологическом порядке
    dateKeys.sort((a, b) => {
        if (a === 'Сегодня') return -1;
        if (b === 'Сегодня') return 1;
        if (a === 'Вчера') return -1;
        if (b === 'Вчера') return 1;
        return 0; // остальные в порядке поступления
    });
    
    dateKeys.forEach(dateKey => {
        // Создаем заголовок группы
        const dateGroup = document.createElement('div');
        dateGroup.className = 'notification-date-group';
        dateGroup.textContent = dateKey;
        notificationsList.appendChild(dateGroup);
        
        // Отображаем уведомления в группе
        groupedNotifications[dateKey].forEach(notification => {
            const notificationItem = createNotificationElement(notification);
            notificationsList.appendChild(notificationItem);
        });
    });
}

// Создание элемента уведомления
function createNotificationElement(notification) {
    const notificationItem = document.createElement('div');
    notificationItem.className = `notification-item${notification.is_read ? '' : ' unread'}`;
    notificationItem.dataset.id = notification.id;
    notificationItem.dataset.read = notification.is_read ? 'true' : 'false';

    // Определение типа уведомления для стилизации
    let notificationContent;
    try {
        notificationContent = JSON.parse(notification.content);
    } catch (e) {
        notificationContent = { text: 'Ошибка отображения уведомления' };
    }

    // Выбор иконки в зависимости от типа уведомления
    let avatarHTML;
    if (notification.sender && notification.sender.avatar_type === 'color') {
        avatarHTML = `<div class="notification-avatar" style="background-color: ${notification.sender.avatar_value}">
            <span>${notification.sender.first_name.charAt(0).toUpperCase()}</span>
        </div>`;
    } else if (notification.sender && notification.sender.avatar_type === 'image') {
        avatarHTML = `<div class="notification-avatar">
            <img src="${notification.sender.avatar_value}" alt="avatar">
        </div>`;
    } else {
        let iconColor;
        switch (notification.type) {
            case 'new_follower': iconColor = '#4ECDC4'; break;
            case 'new_like': iconColor = '#FF6B6B'; break;
            case 'new_dislike': iconColor = '#FF6B6B'; break;
            case 'new_comment': iconColor = '#7F8CFF'; break;
            case 'comment_like': iconColor = '#44D62C'; break;
            case 'comment_dislike': iconColor = '#F39C12'; break;
            case 'verification': iconColor = '#44D62C'; break;
            case 'unverification': iconColor = '#F39C12'; break;
            default: iconColor = '#CCCCCC';
        }
        avatarHTML = `<div class="notification-avatar" style="background-color: ${iconColor}">
            <span>${getNotificationIcon(notification.type)}</span>
        </div>`;
    }

    // Форматирование текста уведомления
    let notificationText = '';
    if (notificationContent && notificationContent.text) {
        notificationText = notificationContent.text;
    } else if (notification.type === 'new_follower') {
        notificationText = `${notification.sender.first_name} подписался(-ась) на вас`;
    } else if (notification.type === 'new_like') {
        notificationText = `${notification.sender.first_name} оценил(-а) ваш пост`;
    } else if (notification.type === 'new_dislike') {
        notificationText = `${notification.sender.first_name} дизлайкнул(-а) ваш пост`;
    } else if (notification.type === 'new_comment') {
        notificationText = `${notification.sender.first_name} оставил(-а) комментарий к вашему посту`;
    } else if (notification.type === 'comment_like') {
        notificationText = `${notification.sender.first_name} оценил(-а) ваш комментарий`;
    } else if (notification.type === 'comment_dislike') {
        notificationText = `${notification.sender.first_name} дизлайкнул(-а) ваш комментарий`;
    } else if (notification.type === 'verification') {
        notificationText = 'Ваш аккаунт верифицирован!';
    } else if (notification.type === 'unverification') {
        notificationText = 'Верификация вашего аккаунта отменена';
    }

    // Создаем относительное время - используем форматированное время с сервера если есть
    const timeAgo = (notification.time_formatted && notification.time_formatted.display) || formatTimeAgo(new Date(notification.created_at));

    // Добавляем тип уведомления
    const typeName = getNotificationTypeName(notification.type);

    notificationItem.innerHTML = `
        ${avatarHTML}
        <div class="notification-content">
            <div class="notification-type">${typeName}</div>
            <p class="notification-text">${notificationText}</p>
            <span class="notification-time" data-utc-time="${notification.created_at}">${timeAgo}</span>
        </div>
        <span class="notification-close" data-id="${notification.id}">&times;</span>
    `;

    // Обработчик клика по уведомлению
    notificationItem.addEventListener('click', function(event) {
        // Проверяем, был ли клик по кнопке закрытия
        if (event.target.classList.contains('notification-close')) {
            event.stopPropagation();
            deleteNotification(notification.id);
            return;
        }

        // Если не прочитано, отмечаем как прочитанное
        if (!notification.is_read) {
            markNotificationAsRead(notification.id);
            // Добавляем визуальный эффект прочтения
            this.classList.add('marking-read');
            this.dataset.read = 'true';
            setTimeout(() => {
                this.classList.remove('unread');
            }, 300);
        }

        // Если есть ссылка, переходим по ней
        if (notification.link) {
            window.location.href = notification.link;
        }
        
        // В любом случае НЕ закрываем меню, чтобы пользователь мог продолжить просмотр
    });

    // Обработчик для кнопки закрытия (при наведении)
    const closeBtn = notificationItem.querySelector('.notification-close');
    closeBtn.addEventListener('click', function(event) {
        event.stopPropagation();
        deleteNotification(notification.id);
    });

    return notificationItem;
}

// Получение иконки для типа уведомления
function getNotificationIcon(type) {
    switch (type) {
        case 'new_follower':
            return '👤';
        case 'new_like':
            return '❤️';
        case 'new_comment':
            return '💬';
        case 'comment_like':
            return '👍';
        case 'verification':
            return '✅';
        case 'unverification':
            return '❌';
        default:
            return '📣';
    }
}

// Исправленная функция форматирования времени
function formatTimeAgo(date) {
    try {
        // Если передано форматированное время с сервера, используем его
        if (typeof date === 'string' && date.includes('назад')) {
            return date;
        }
        
        const now = new Date();
        const diffMs = now - date;
        const diffSec = Math.floor(diffMs / 1000);
        
        if (diffSec < 10) return 'только что';
        if (diffSec < 60) return `${diffSec} ${pluralize(diffSec, 'секунда', 'секунды', 'секунд')} назад`;
        
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin} ${pluralize(diffMin, 'минута', 'минуты', 'минут')} назад`;
        
        const diffHour = Math.floor(diffMin / 60);
        if (diffHour < 24) return `${diffHour} ${pluralize(diffHour, 'час', 'часа', 'часов')} назад`;
        
        const diffDay = Math.floor(diffHour / 24);
        if (diffDay < 7) return `${diffDay} ${pluralize(diffDay, 'день', 'дня', 'дней')} назад`;
        
        const diffWeek = Math.floor(diffDay / 7);
        if (diffWeek < 5) return `${diffWeek} ${pluralize(diffWeek, 'неделя', 'недели', 'недель')} назад`;
        
        const diffMonth = Math.floor(diffDay / 30);
        if (diffMonth < 12) return `${diffMonth} ${pluralize(diffMonth, 'месяц', 'месяца', 'месяцев')} назад`;
        
        const diffYear = Math.floor(diffDay / 365);
        return `${diffYear} ${pluralize(diffYear, 'год', 'года', 'лет')} назад`;
    } catch (error) {
        return 'давно';
    }
}

// Склонение существительных
function declOfNum(n, titles) {
    return titles[(n % 10 === 1 && n % 100 !== 11) ? 0 : ((n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? 1 : 2)];
}

// Отметка уведомления как прочитанного
function markNotificationAsRead(id) {
    fetch(`/api/notifications/${id}/read`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        }
    })
    .then(response => {
        if (!response.ok) throw new Error('Ошибка отметки уведомления как прочитанное');
        return response.json();
    })
    .then(data => {
        if (data.success) {
            // Находим уведомление в кэше и обновляем его статус
            const notification = cachedNotifications.find(n => n.id === parseInt(id));
            if (notification) {
                notification.is_read = true;
            }
            
            // Обновляем счетчик
            fetchNotificationCount();
            
            // Обновляем UI, если активен фильтр "непрочитанные"
            if (currentNotificationsFilter === 'unread') {
                renderNotifications(cachedNotifications);
            }
        }
    })
    .catch(error => {
        console.error('Ошибка при отметке уведомления как прочитанное:', error);
    });
}

// Удаление уведомления
function deleteNotification(id) {
    fetch(`/api/notifications/${id}`, {
        method: 'DELETE'
    })
    .then(response => {
        if (!response.ok) throw new Error('Ошибка удаления уведомления');
        return response.json();
    })
    .then(data => {
        if (data.success) {
            // Удаляем из кэша
            cachedNotifications = cachedNotifications.filter(n => n.id !== parseInt(id));
            
            // Удаляем из DOM с анимацией
            const notificationItem = document.querySelector(`.notification-item[data-id="${id}"]`);
            if (notificationItem) {
                notificationItem.style.height = notificationItem.offsetHeight + 'px';
                notificationItem.style.opacity = '0';
                notificationItem.style.transform = 'translateX(30px)';
                
                setTimeout(() => {
                    notificationItem.remove();
                    
                    // Проверяем, остались ли уведомления
                    const visibleNotifications = document.querySelectorAll('.notification-item');
                    if (visibleNotifications.length === 0) {
                        renderNotifications(cachedNotifications);
                    }
                }, 300);
            }
            
            // Обновляем счетчик
            fetchNotificationCount();
        }
    })
    .catch(error => {
        console.error('Ошибка при удалении уведомления:', error);
    });
}

// Отметка всех уведомлений как прочитанных
function markAllNotificationsRead() {
    fetch('/api/notifications/read-all', {
        method: 'POST'
    })
    .then(response => {
        if (!response.ok) throw new Error('Ошибка отметки всех уведомлений как прочитанные');
        return response.json();
    })
    .then(data => {
        if (data.success) {
            // Обновляем кэш
            cachedNotifications.forEach(notification => {
                notification.is_read = true;
            });
            
            // Обновляем UI - убираем класс unread у всех элементов
            document.querySelectorAll('.notification-item').forEach(item => {
                item.classList.add('marking-read');
                setTimeout(() => {
                    item.classList.remove('unread');
                    item.dataset.read = 'true';
                }, 300);
            });
            
            // Скрываем бэйдж
            const notificationsBadge = document.getElementById('notificationsBadge');
            if (notificationsBadge) {
            notificationsBadge.style.display = 'none';
            }
            
            // Если активен фильтр "непрочитанные", показываем пустое состояние
            if (currentNotificationsFilter === 'unread') {
                setTimeout(() => {
                    renderNotifications(cachedNotifications);
                }, 600);
            }
        }
    })
    .catch(error => {
        console.error('Ошибка при отметке всех уведомлений как прочитанные:', error);
    });
}

// Очистка всех уведомлений
function clearAllNotifications() {
    // Только подтверждение для большого количества уведомлений
    if (cachedNotifications.length > 5 && !confirm('Удалить все уведомления?')) {
        return;
    }

    // Показываем индикатор загрузки
    notificationsList.innerHTML = `
        <div class="notifications-loading">
            Удаление уведомлений
            <span class="dot-flashing"></span>
        </div>
    `;

    // Создаем массив промисов для удаления всех уведомлений
    const deletePromises = cachedNotifications.map(notification => 
        fetch(`/api/notifications/${notification.id}`, {
            method: 'DELETE'
        }).then(response => response.json())
    );

    // Ждем выполнения всех запросов
    Promise.all(deletePromises)
        .then(() => {
            // Очищаем кэш
            cachedNotifications = [];
            
            // Обновляем UI
            renderNotifications(cachedNotifications);
            
            // Скрываем бэйдж
            const notificationsBadge = document.getElementById('notificationsBadge');
            if (notificationsBadge) {
            notificationsBadge.style.display = 'none';
            }
        })
        .catch(error => {
            console.error('Ошибка при удалении уведомлений:', error);
            fetchNotifications(); // Перезагружаем уведомления в случае ошибки
        });
}

// Инициализация работы с уведомлениями
function initNotifications() {
    // Добавляем обработчики событий
    if (markAllReadBtn) {
        markAllReadBtn.addEventListener('click', markAllNotificationsRead);
    }
    
    if (clearAllNotificationsBtn) {
        clearAllNotificationsBtn.addEventListener('click', clearAllNotifications);
    }
    
    // Инициализируем фильтры
    initNotificationFilters();
    
    // Загружаем количество непрочитанных уведомлений
    fetchNotificationCount();
    
    // Устанавливаем периодическую проверку
    if (notificationsInterval) {
        clearInterval(notificationsInterval);
    }
    
    notificationsInterval = setInterval(() => {
        fetchNotificationCount();
    }, NOTIFICATIONS_CHECK_INTERVAL);
}

// Запускаем инициализацию при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    // Проверяем, авторизован ли пользователь
    fetch('/api/me')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                // Пользователь авторизован, инициализируем уведомления
                initNotifications();
            }
        })
        .catch(error => {
            console.error('Ошибка при проверке авторизации:', error);
        });
});

// Функция для обновления времени в уведомлениях
function updateNotificationTimes() {
    const notificationElements = document.querySelectorAll('.notification-item');
    notificationElements.forEach(element => {
        const timeElement = element.querySelector('.notification-time');
        if (timeElement && timeElement.dataset.utcTime) {
            const utcTime = timeElement.dataset.utcTime;
            timeElement.textContent = formatRelativeTime(utcTime);
        }
    });
}

// Обновляем время каждую минуту
setInterval(updateNotificationTimes, 60000);

// Обработчик клика по кнопке профиля
function openMyProfile() {
    if (currentUser && currentUser.username) {
        window.location.href = `/profile/@${currentUser.username}`;
    }
}

// Добавляем обработчик для кнопки профиля
document.addEventListener('DOMContentLoaded', function() {
    const profileBtn = document.getElementById('profileBtn');
    if (profileBtn) {
        profileBtn.addEventListener('click', function(e) {
            e.preventDefault();
            openMyProfile();
        });
    }
});

// Проверка синхронизации времени между сервером и клиентом
fetch('/api/time')
  .then(r => r.json())
  .then(data => {
    const serverUtc = new Date(data.utc);
    const clientUtc = new Date();
    const diff = Math.abs(clientUtc.getTime() - serverUtc.getTime()) / 1000;
    if (diff > 60) {
      console.warn('ВНИМАНИЕ: Время на сервере и клиенте отличается более чем на минуту!');
      console.warn('Время сервера (UTC):', serverUtc.toISOString(), 'Время клиента (UTC):', clientUtc.toISOString());
    }
  });

// Функции для работы с эмодзи-пикером
let emojiPickerVisible = false;

function toggleEmojiPicker() {
    const emojiPicker = document.getElementById('emojiPicker');
    const emojiBtn = document.querySelector('.emoji-btn');
    if (!emojiPicker || !emojiBtn) return;
    
    if (emojiPickerVisible) {
        emojiPicker.style.display = 'none';
        emojiPickerVisible = false;
    } else {
        // Позиционируем пикер рядом с кнопкой
        const btnRect = emojiBtn.getBoundingClientRect();
        const pickerWidth = 360; // Увеличенная ширина пикера
        const pickerHeight = 400; // Увеличенная высота пикера
        
        // Проверяем, поместится ли пикер справа от кнопки
        let left = btnRect.left;
        if (left + pickerWidth > window.innerWidth) {
            left = window.innerWidth - pickerWidth - 10;
        }
        
        // Позиционируем сверху от кнопки
        let top = btnRect.top - pickerHeight - 10;
        if (top < 10) {
            // Если не помещается сверху, показываем снизу
            top = btnRect.bottom + 10;
        }
        
        emojiPicker.style.left = left + 'px';
        emojiPicker.style.top = top + 'px';
        emojiPicker.style.display = 'block';
        emojiPickerVisible = true;
        
        // Закрываем при клике вне пикера
        setTimeout(() => {
            document.addEventListener('click', closeEmojiPickerOnClickOutside);
        }, 100);
    }
}

function closeEmojiPickerOnClickOutside(event) {
    const emojiPicker = document.getElementById('emojiPicker');
    const emojiBtn = document.querySelector('.emoji-btn');
    
    if (emojiPicker && !emojiPicker.contains(event.target) && 
        emojiBtn && !emojiBtn.contains(event.target)) {
        emojiPicker.style.display = 'none';
        emojiPickerVisible = false;
        document.removeEventListener('click', closeEmojiPickerOnClickOutside);
    }
}

function insertEmoji(emoji) {
    const postText = document.getElementById('postText');
    if (!postText) return;
    
    const start = postText.selectionStart;
    const end = postText.selectionEnd;
    const text = postText.value;
    
    // Вставляем эмодзи в позицию курсора
    const newText = text.substring(0, start) + emoji + text.substring(end);
    postText.value = newText;
    
    // Устанавливаем курсор после вставленного эмодзи
    postText.selectionStart = postText.selectionEnd = start + emoji.length;
    
    // Фокусируемся на поле ввода
    postText.focus();
    
    // Обновляем состояние кнопки публикации
    updatePublishButton();
    
    // Закрываем пикер
    toggleEmojiPicker();
}

// Функция для показа деликатного контента
function showSensitiveContent(button) {
    const sensitiveContent = button.closest('.sensitive-content');
    const media = sensitiveContent.querySelector('.post-image, .post-video');
    const overlay = sensitiveContent.querySelector('.sensitive-overlay');
    
    // Убираем блюр
    media.classList.remove('blurred');
    
    // Скрываем оверлей
    overlay.style.display = 'none';
    
    // Добавляем анимацию появления
    media.style.transition = 'filter 0.3s ease';
    media.style.filter = 'blur(0px)';
}

// Функция для адаптации размера текста деликатного контента
function adaptSensitiveContentSize() {
    const sensitiveContents = document.querySelectorAll('.sensitive-content');
    
    sensitiveContents.forEach(content => {
        const media = content.querySelector('.post-image, .post-video');
        const overlay = content.querySelector('.sensitive-overlay');
        
        if (media && overlay) {
            const rect = media.getBoundingClientRect();
            const width = rect.width;
            
            // Убираем предыдущие классы размера
            overlay.classList.remove('small-size', 'tiny-size');
            
            // Применяем соответствующий класс размера
            if (width <= 80) {
                overlay.classList.add('tiny-size');
            } else if (width <= 120) {
                overlay.classList.add('small-size');
            }
        }
    });
}

// Вызываем адаптацию при загрузке страницы и изменении размера окна
document.addEventListener('DOMContentLoaded', adaptSensitiveContentSize);
window.addEventListener('resize', adaptSensitiveContentSize);

// Также адаптируем при изменении ориентации устройства
window.addEventListener('orientationchange', () => {
    setTimeout(adaptSensitiveContentSize, 500);
});