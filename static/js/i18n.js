/**
 * Система интернационализации (i18n).
 * Поддерживаемые языки: ru, en, es, fr.
 */
const I18n = (() => {
  const LANGS = {
    ru: { label: 'Русский',  flag: '🇷🇺' },
    en: { label: 'English',  flag: '🇬🇧' },
    es: { label: 'Español',  flag: '🇪🇸' },
    fr: { label: 'Français', flag: '🇫🇷' },
  };

  let currentLang = 'ru';

  const dict = {
    // ── Логин ──
    login_agent_id:       { ru: 'Agent ID',        en: 'Agent ID',        es: 'ID de Agente',     fr: 'ID Agent' },
    login_access_code:    { ru: 'Access Code',      en: 'Access Code',     es: 'Código de acceso', fr: "Code d'accès" },
    login_submit:         { ru: 'Войти',            en: 'Log In',          es: 'Entrar',           fr: 'Connexion' },
    login_error:          { ru: 'Неверный логин или пароль', en: 'Invalid username or password', es: 'Usuario o contraseña incorrectos', fr: "Nom d'utilisateur ou mot de passe incorrect" },

    // ── Меню ──
    menu_title:           { ru: 'Операции',         en: 'Operations',      es: 'Operaciones',      fr: 'Opérations' },
    menu_logout:          { ru: 'Выход',            en: 'Logout',          es: 'Salir',            fr: 'Déconnexion' },
    menu_subtitle:        { ru: 'Выберите операцию для расшифровки, Агент.', en: 'Select a decryption operation, Agent.', es: 'Seleccione una operación de descifrado, Agente.', fr: 'Choisissez une opération de décryptage, Agent.' },
    menu_record:          { ru: 'Рекорд',           en: 'Best',            es: 'Récord',           fr: 'Record' },

    // ── Уровни сложности ──
    diff_training:        { ru: 'Обучение',         en: 'Training',        es: 'Entrenamiento',    fr: 'Entraînement' },
    diff_beginner:        { ru: 'Начало',           en: 'Beginner',        es: 'Principiante',     fr: 'Débutant' },
    diff_intermediate:    { ru: 'Средний',          en: 'Intermediate',    es: 'Intermedio',       fr: 'Intermédiaire' },
    diff_advanced:        { ru: 'Продвинутый',      en: 'Advanced',        es: 'Avanzado',         fr: 'Avancé' },
    diff_expert:          { ru: 'Эксперт',          en: 'Expert',          es: 'Experto',          fr: 'Expert' },

    // ── Фильтры ──
    filter_all:           { ru: 'Все',              en: 'All',             es: 'Todos',            fr: 'Tous' },
    filter_completed:     { ru: 'Пройдено',         en: 'Completed',       es: 'Completado',       fr: 'Terminé' },
    filter_not_completed: { ru: 'Не пройдено',      en: 'Not completed',   es: 'No completado',    fr: 'Non terminé' },
    filter_search_placeholder: { ru: 'Поиск…',      en: 'Search…',         es: 'Buscar…',          fr: 'Rechercher…' },

    // ── Карточка уровня ──
    card_field:           { ru: 'Поле',             en: 'Field',           es: 'Campo',            fr: 'Champ' },
    card_colors:          { ru: 'Цвета',            en: 'Colors',          es: 'Colores',          fr: 'Couleurs' },

    // ── Игра ──
    game_back:            { ru: '← Назад',          en: '← Back',          es: '← Atrás',          fr: '← Retour' },
    game_target:          { ru: 'Цель',             en: 'Target',          es: 'Objetivo',         fr: 'Cible' },
    game_moves:           { ru: 'Ходы',             en: 'Moves',           es: 'Movimientos',      fr: 'Coups' },
    game_rotations:       { ru: 'Вращения',         en: 'Rotations',       es: 'Giros',            fr: 'Rotations' },
    game_matched:         { ru: 'Совпало',          en: 'Matched',         es: 'Coincidencias',    fr: 'Correspondances' },
    game_ccw_title:       { ru: 'Q — против часовой', en: 'Q — counter-clockwise', es: 'Q — sentido antihorario', fr: 'Q — sens antihoraire' },
    game_cw_title:        { ru: 'E — по часовой',    en: 'E — clockwise',    es: 'E — sentido horario', fr: 'E — sens horaire' },
    game_restart:         { ru: 'Рестарт',           en: 'Restart',          es: 'Reiniciar',        fr: 'Redémarrer' },
    game_records:         { ru: 'Рекорды',           en: 'Records',          es: 'Récords',          fr: 'Records' },

    // ── Победа ──
    win_title:            { ru: 'Миссия выполнена',  en: 'Mission Complete', es: 'Misión cumplida', fr: 'Mission accomplie' },
    win_subtitle:         { ru: 'Разведданные расшифрованы, Агент.', en: 'Intelligence decoded, Agent.', es: 'Inteligencia descifrada, Agente.', fr: 'Renseignements déchiffrés, Agent.' },
    win_moves:            { ru: 'Ходы',             en: 'Moves',           es: 'Movimientos',      fr: 'Coups' },
    win_rotations:        { ru: 'Вращения',         en: 'Rotations',       es: 'Giros',            fr: 'Rotations' },
    win_time:             { ru: 'Время',            en: 'Time',            es: 'Tiempo',           fr: 'Temps' },
    win_retry:            { ru: 'Повторить',         en: 'Retry',           es: 'Reintentar',       fr: 'Réessayer' },
    win_to_menu:          { ru: 'К операциям',       en: 'To operations',   es: 'A operaciones',    fr: 'Aux opérations' },

    // ── Рекорды ──
    rec_title:            { ru: 'Рекорды — Уровень', en: 'Records — Level', es: 'Récords — Nivel', fr: 'Records — Niveau' },
    rec_back:             { ru: '← К уровню',        en: '← To level',      es: '← Al nivel',      fr: '← Au niveau' },
    rec_tab_all:          { ru: 'Все агенты',         en: 'All agents',      es: 'Todos los agentes', fr: 'Tous les agents' },
    rec_tab_my:           { ru: 'Мои записи',         en: 'My records',      es: 'Mis registros',   fr: 'Mes records' },
    rec_col_num:          { ru: '#',                  en: '#',               es: '#',               fr: '#' },
    rec_col_agent:        { ru: 'Агент',              en: 'Agent',           es: 'Agente',          fr: 'Agent' },
    rec_col_moves:        { ru: 'Ходы',              en: 'Moves',           es: 'Movimientos',     fr: 'Coups' },
    rec_col_rotations:    { ru: 'Вращ.',            en: 'Rot.',            es: 'Giros',           fr: 'Rot.' },
    rec_col_time:         { ru: 'Время',             en: 'Time',            es: 'Tiempo',          fr: 'Temps' },
    rec_col_date:         { ru: 'Дата',              en: 'Date',            es: 'Fecha',           fr: 'Date' },
    rec_empty:            { ru: 'Записей пока нет.',  en: 'No records yet.', es: 'Aún no hay registros.', fr: 'Aucun record pour le moment.' },
    rec_replay:           { ru: '▶ Replay',           en: '▶ Replay',        es: '▶ Replay',        fr: '▶ Replay' },

    // ── Replay ──
    replay_heading:       { ru: 'Replay',            en: 'Replay',          es: 'Replay',          fr: 'Replay' },
    replay_step:          { ru: 'Ход',               en: 'Step',            es: 'Paso',            fr: 'Coup' },
    replay_pause_label:   { ru: 'Пауза',            en: 'Delay',           es: 'Pausa',           fr: 'Pause' },
    replay_ms:            { ru: 'мс',                en: 'ms',              es: 'ms',              fr: 'ms' },
    replay_play:          { ru: '▶ Play',            en: '▶ Play',          es: '▶ Play',          fr: '▶ Play' },
    replay_pause_btn:     { ru: '⏸ Пауза',          en: '⏸ Pause',         es: '⏸ Pausa',         fr: '⏸ Pause' },
    replay_stop:          { ru: '■ Стоп',            en: '■ Stop',          es: '■ Parar',         fr: '■ Stop' },

    // ── Профиль ──
    profile_title:        { ru: 'Профиль агента',    en: 'Agent Profile',   es: 'Perfil del agente', fr: "Profil de l'agent" },
    profile_back:         { ru: '← Назад',           en: '← Back',          es: '← Atrás',         fr: '← Retour' },
    profile_username:     { ru: 'Логин',             en: 'Username',        es: 'Usuario',         fr: "Nom d'utilisateur" },
    profile_display_name: { ru: 'Позывной',          en: 'Call sign',       es: 'Nombre clave',    fr: 'Indicatif' },
    profile_default_lang: { ru: 'Язык по умолчанию', en: 'Default language', es: 'Idioma por defecto', fr: 'Langue par défaut' },
    profile_save:         { ru: 'Сохранить',          en: 'Save',            es: 'Guardar',         fr: 'Enregistrer' },
    profile_saved:        { ru: 'Сохранено!',         en: 'Saved!',          es: '¡Guardado!',      fr: 'Enregistré !' },
    profile_btn:          { ru: 'Профиль',            en: 'Profile',         es: 'Perfil',          fr: 'Profil' },

    // ── Регистрация ──
    reg_title:            { ru: 'Регистрация',         en: 'Registration',      es: 'Registro',           fr: 'Inscription' },
    reg_username:         { ru: 'Логин',                en: 'Username',          es: 'Usuario',            fr: "Nom d'utilisateur" },
    reg_email:            { ru: 'Email',                en: 'Email',             es: 'Correo electrónico', fr: 'Email' },
    reg_display_name:     { ru: 'Позывной',             en: 'Display name',      es: 'Nombre clave',       fr: 'Indicatif' },
    reg_password:         { ru: 'Пароль',               en: 'Password',          es: 'Contraseña',         fr: 'Mot de passe' },
    reg_password_confirm: { ru: 'Повторите пароль',     en: 'Confirm password',  es: 'Confirmar contraseña', fr: 'Confirmer le mot de passe' },
    reg_submit:           { ru: 'Зарегистрироваться',   en: 'Register',          es: 'Registrarse',        fr: "S'inscrire" },
    reg_have_account:     { ru: 'Уже есть аккаунт?',    en: 'Already have an account?', es: '¿Ya tienes cuenta?', fr: 'Vous avez déjà un compte ?' },
    reg_login_link:       { ru: 'Войти',                en: 'Log in',            es: 'Entrar',             fr: 'Connexion' },
    reg_success_title:    { ru: 'Проверьте почту',      en: 'Check your email',  es: 'Revise su correo',   fr: 'Vérifiez votre email' },
    reg_success_msg:      { ru: 'Письмо с подтверждением отправлено. Перейдите по ссылке из письма.', en: 'A confirmation email has been sent. Click the link in the email.', es: 'Se ha enviado un correo de confirmación. Haga clic en el enlace del correo.', fr: 'Un email de confirmation a été envoyé. Cliquez sur le lien dans le mail.' },
    login_no_account:     { ru: 'Нет аккаунта?',        en: 'No account?',       es: '¿Sin cuenta?',       fr: 'Pas de compte ?' },
    login_register_link:  { ru: 'Регистрация',          en: 'Register',          es: 'Registrarse',        fr: "S'inscrire" },
    login_not_verified:   { ru: 'Email не подтверждён. Проверьте почту.', en: 'Email not verified. Check your inbox.', es: 'Email no verificado. Revise su correo.', fr: 'Email non vérifié. Vérifiez votre boîte de réception.' },
    reg_error_passwords_mismatch: { ru: 'Пароли не совпадают', en: 'Passwords do not match', es: 'Las contraseñas no coinciden', fr: 'Les mots de passe ne correspondent pas' },
    reg_error_username_taken:     { ru: 'Логин уже занят',      en: 'Username already taken', es: 'Usuario ya en uso',   fr: "Nom d'utilisateur déjà pris" },
    reg_error_email_taken:        { ru: 'Email уже зарегистрирован', en: 'Email already registered', es: 'Correo ya registrado', fr: 'Email déjà enregistré' },
    reg_error_username_short:     { ru: 'Логин минимум 3 символа',   en: 'Username min 3 characters', es: 'Usuario mínimo 3 caracteres', fr: "Nom d'utilisateur min 3 caractères" },
    reg_error_password_short:     { ru: 'Пароль минимум 6 символов', en: 'Password min 6 characters', es: 'Contraseña mínimo 6 caracteres', fr: 'Mot de passe min 6 caractères' },
    reg_error_invalid_email:      { ru: 'Некорректный email',        en: 'Invalid email',             es: 'Email inválido',               fr: 'Email invalide' },
    reg_error_generic:            { ru: 'Ошибка регистрации',        en: 'Registration error',        es: 'Error de registro',            fr: "Erreur d'inscription" },

    // ── Общие ──
    lang_label:           { ru: 'Язык',              en: 'Language',        es: 'Idioma',          fr: 'Langue' },
  };

  function t(key) {
    const entry = dict[key];
    if (!entry) return key;
    return entry[currentLang] || entry['en'] || key;
  }

  function setLang(lang) {
    if (!LANGS[lang]) return;
    currentLang = lang;
    localStorage.setItem('hexaspy_lang', lang);
    document.documentElement.lang = lang;
  }

  function getLang() { return currentLang; }

  function getLangs() { return LANGS; }

  function init(defaultLang) {
    const stored = localStorage.getItem('hexaspy_lang');
    const lang = defaultLang || stored || 'ru';
    setLang(lang);
  }

  return { t, setLang, getLang, getLangs, init };
})();
