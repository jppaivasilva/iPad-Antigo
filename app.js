/* Painel para iPad antigo — ES5 puro (sem let/const, arrow, fetch, Intl). */
(function () {
  'use strict';

  var CONFIG = {
    trocaNoticiasSeg: 20,
    recarregarDadosMin: 10,
    tempoAoVivoMin: 15,
    recarregarPaginaHoras: 6,   // evita vazamento de memória no Safari antigo
    noiteInicio: 23,            // relógio noturno entra sozinho às 23h…
    noiteFim: 6,                // …e sai às 6h
    noiteVoltaMin: 5,           // à noite, depois de sair com um toque, volta após 5 min parado
    retratosTrocaSeg: 15,       // fotos (deslize para a esquerda) trocam a cada 15 s
    // Câmeras (deslize para a direita): imagens do go2rtc da casa. O iPad
    // tenta os endereços em ordem e fica com o primeiro que responder.
    camerasEnderecos: ['http://192.168.16.200:1984', 'http://100.120.205.15:1984'],
    cameras: [
      { nome: 'Garagem', src: 'garagem_sd' },
      { nome: 'Portão', src: 'portao1_sd' },
      { nome: 'Porta', src: 'porta2_sd' }
    ],
    camGrandeSeg: 1,            // a câmera grande atualiza a cada 1 s…
    camPequenaSeg: 3,           // …as pequenas a cada 3 s
    camSemSinalSeg: 15          // sem imagem nova por 15 s: "sem sinal"
  };

  var DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  // Códigos WMO usados pelo Open-Meteo -> tipo de ícone + descrição
  function clima(c, dia) {
    if (c === 0) return { i: dia ? 'sol' : 'lua', d: 'Céu limpo' };
    if (c === 1 || c === 2) return { i: dia ? 'solnuvem' : 'luanuvem', d: c === 1 ? 'Poucas nuvens' : 'Parcialmente nublado' };
    if (c === 3) return { i: 'nuvem', d: 'Nublado' };
    if (c === 45 || c === 48) return { i: 'neblina', d: 'Neblina' };
    if (c >= 51 && c <= 57) return { i: 'garoa', d: 'Garoa' };
    if (c >= 61 && c <= 67) return { i: 'chuva', d: c >= 65 ? 'Chuva forte' : 'Chuva' };
    if (c >= 71 && c <= 77) return { i: 'neve', d: 'Neve' };
    if (c >= 80 && c <= 82) return { i: 'chuva', d: 'Pancadas de chuva' };
    if (c >= 95) return { i: 'tempestade', d: 'Tempestade' };
    return { i: 'nuvem', d: '—' };
  }

  /* Ícones em SVG (os emojis do iOS 9 aparecem minúsculos) */
  /* Tema Pontos: ícones feitos de pontos (traço pontilhado com ponta
     redonda), em branco e cinza; só o raio da tempestade é vermelho. */
  var BRANCO = '#f2f2f2', CINZA = '#8c8c8c', VERMELHO = '#ff3b30';
  var PONTILHADO = ' fill="none" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="0 7.2"';
  function svgSol(cx, cy, r) {
    var raios = '', k, ang;
    for (k = 0; k < 8; k++) {
      ang = k * Math.PI / 4;
      raios += '<circle cx="' + (cx + Math.cos(ang) * (r + 8)).toFixed(1) + '" cy="' + (cy + Math.sin(ang) * (r + 8)).toFixed(1) + '" r="2.6"/>';
    }
    return '<g fill="' + BRANCO + '">' + raios + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/></g>';
  }
  function svgLua(cx, cy, r) {
    return '<path fill="' + BRANCO + '" d="M' + (cx + r * 0.3) + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + (cy + r * 0.35) +
      'A' + (r * 0.8) + ' ' + (r * 0.8) + ' 0 0 1 ' + (cx + r * 0.3) + ' ' + (cy - r) + 'Z"/>';
  }
  function svgNuvem(cor, dy) {
    dy = dy || 0;
    return '<path stroke="' + (cor || CINZA) + '"' + PONTILHADO + ' d="M18 ' + (48 + dy) + 'H47A10 10 0 0 0 47 ' + (28 + dy) +
      'A14 14 0 0 0 21 ' + (25 + dy) + 'A11.5 11.5 0 0 0 18 ' + (48 + dy) + 'Z"/>';
  }
  function svgGotas(n) {
    var g = '', k, x;
    for (k = 0; k < n; k++) {
      x = 22 + k * (24 / Math.max(1, n - 1));
      g += '<circle cx="' + x + '" cy="52" r="2.4"/><circle cx="' + (x - 3) + '" cy="60" r="2.4"/>';
    }
    return '<g fill="' + BRANCO + '">' + g + '</g>';
  }
  function icone(tipo) {
    var c = '';
    if (tipo === 'sol') c = svgSol(32, 32, 11);
    else if (tipo === 'lua') c = svgLua(30, 32, 16);
    else if (tipo === 'solnuvem') c = svgSol(42, 20, 7) + svgNuvem(null, 6);
    else if (tipo === 'luanuvem') c = svgLua(38, 20, 11) + svgNuvem(null, 6);
    else if (tipo === 'nuvem') c = svgNuvem(BRANCO);
    else if (tipo === 'neblina') c = '<g stroke="' + CINZA + '"' + PONTILHADO + '><path d="M12 24H52"/><path d="M8 34H48"/><path d="M16 44H56"/></g>';
    else if (tipo === 'garoa') c = svgNuvem(null, -6) + svgGotas(3);
    else if (tipo === 'chuva') c = svgNuvem(null, -6) + svgGotas(4);
    else if (tipo === 'neve') c = svgNuvem(null, -6) + '<g fill="' + BRANCO + '"><circle cx="22" cy="54" r="3"/><circle cx="32" cy="59" r="3"/><circle cx="42" cy="54" r="3"/></g>';
    else if (tipo === 'tempestade') c = svgNuvem(null, -6) + '<path fill="' + VERMELHO + '" d="M34 40L24 54h8l-4 10 12-16h-8l4-8z"/>';
    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' + c + '</svg>';
  }

  /* Letreiro de pontos (matriz 5x7, desenhada aqui mesmo): cada caractere
     vira uma grade de bolinhas; as acesas formam o número e as apagadas
     ficam bem escuras ao fundo, como num painel de LED. */
  var MATRIZ = {
    '0': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
    '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
    '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
    '-': ['...', '...', '...', '###', '...', '...', '...'],
    '°': ['.#.', '#.#', '.#.', '...', '...', '...', '...'],
    ':': ['.', '.', 'r', '.', 'r', '.', '.'], // os dois pontos são o ponto vermelho
    '~': ['.r.r.'] // os dois pontos deitados (relógio da noite em retrato)
  };
  function letreiro(txt) {
    var html = '', k, l, c, g, linha;
    for (k = 0; k < txt.length; k++) {
      g = MATRIZ[txt.charAt(k)];
      if (!g) continue;
      html += '<span class="ch">';
      for (l = 0; l < g.length; l++) {
        linha = '';
        for (c = 0; c < g[l].length; c++) {
          linha += g[l].charAt(c) === '#' ? '<i class="l"></i>' : g[l].charAt(c) === 'r' ? '<i class="r"></i>' : '<i></i>';
        }
        html += '<b>' + linha + '</b>';
      }
      html += '</span>';
    }
    return html;
  }

  function $(id) { return document.getElementById(id); }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  /* Relógio independente do iPad: o iOS 9 tem regras de fuso desatualizadas
     (ainda aplica horário de verão no Brasil). Usamos a hora do servidor
     (cabeçalho Date) e o fuso informado pelo Open-Meteo. As datas "locais"
     são guardadas como UTC deslocado e lidas com getUTC*. */
  var ajuste = 0, fusoSeg = null;
  function agoraMs() { return Date.now() + ajuste; }
  function fuso() { return fusoSeg !== null ? fusoSeg : -new Date().getTimezoneOffset() * 60; }
  function agoraLocal() { return new Date(agoraMs() + fuso() * 1000); }
  // "2026-11-25T14:00" -> Date em hora local da cidade (ler com getUTC*)
  function dataLocal(s) {
    var p = s.split(/[-T:]/);
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], +(p[3] || 0), +(p[4] || 0)));
  }
  function pegarJSON(url, ok, falha) {
    pegarTexto(url, function (txt, data) {
      var j; try { j = JSON.parse(txt); } catch (e) {}
      if (j) ok(j, data); else if (falha) falha();
    }, falha);
  }
  function pegarTexto(url, ok, falha) {
    var x = new XMLHttpRequest();
    x.open('GET', url + (url.indexOf('?') < 0 ? '?' : '&') + '_=' + Date.now(), true);
    x.timeout = 20000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      if (x.status >= 200 && x.status < 300) { ok(x.responseText, x.getResponseHeader('Date')); return; }
      if (falha) falha();
    };
    x.send();
  }

  /* ---------- Relógio ---------- */
  var horaMostrada = '';
  function tique() {
    var d = agoraLocal();
    var hh = dois(d.getUTCHours()), mm = dois(d.getUTCMinutes());
    if (hh + mm !== horaMostrada) {
      horaMostrada = hh + mm;
      $('hora').innerHTML = letreiro(hh + ':' + mm);
      $('retratos-hora').innerHTML = $('cam-hora').innerHTML = hh + ':' + mm;
      $('data').innerHTML = '<b>' + DIAS[d.getUTCDay()].split('-')[0] + '</b> ' + dois(d.getUTCDate()) + ' ' + MESES[d.getUTCMonth()].slice(0, 3);
      relogioNoite(hh, mm);
      if (agenda) mostrarAgenda(); // tira o que já terminou
    }
    var h = d.getUTCHours();
    var noite = CONFIG.noiteInicio > CONFIG.noiteFim
      ? (h >= CONFIG.noiteInicio || h < CONFIG.noiteFim)
      : (h >= CONFIG.noiteInicio && h < CONFIG.noiteFim);
    if (noite !== eraNoite) { eraNoite = noite; noturnoManual = null; } // 23h e 6h: volta ao automático
    if (noite && noturnoManual === false && !retratosAbertos && !camerasAbertas &&
        Date.now() - ultimoToque > CONFIG.noiteVoltaMin * 60000) noturnoManual = null;
    mostrarNoturno(chave !== null && (noturnoManual === null ? noite : noturnoManual));
    setTimeout(tique, 1000 - (agoraMs() % 1000));
  }

  /* ---------- Modo noturno: relógio grande de pontos ---------- */
  // Entra sozinho das 23h às 6h. Um toque sai; à noite ele volta depois de
  // alguns minutos sem tocar. De dia, um toque no painel abre o relógio.
  // Em paisagem fica numa linha (hh:mm); em retrato, horas em cima e minutos
  // embaixo, com os dois pontos vermelhos deitados entre eles.
  var noturnoManual = null, eraNoite = null, noturnoLigado = false;
  function relogioNoite(hh, mm) {
    $('noite').innerHTML = '<div class="ln">' + letreiro(hh) + '</div>' +
      '<div class="ln sep pe">' + letreiro(':') + '</div>' +
      '<div class="ln sep deitado">' + letreiro('~') + '</div>' +
      '<div class="ln">' + letreiro(mm) + '</div>';
  }
  function mostrarNoturno(sim) {
    if (sim === noturnoLigado) return;
    noturnoLigado = sim;
    var n = $('noturno');
    if (sim) {
      fecharRetratos(); // não fica decifrando fotos por baixo
      fecharCameras();  // nem puxando imagem das câmeras
      n.className = 'ligado';
      setTimeout(function () { if (noturnoLigado) n.className = 'ligado visivel'; }, 30);
    } else {
      n.className = 'ligado';
      setTimeout(function () { if (!noturnoLigado) n.className = ''; }, 800);
    }
  }

  // Três telas: câmeras · painel · fotos. Deslizar para a esquerda vai para
  // a tela da direita; para a direita, para a da esquerda.
  // Um toque no relógio noturno sai dele; um toque no painel abre o relógio.
  var ultimoToque = 0, toqueX = 0, toqueY = 0;
  document.addEventListener('touchstart', function (e) {
    var t = e.touches[0]; toqueX = t.clientX; toqueY = t.clientY;
  }, false);
  document.addEventListener('touchmove', function (e) {
    if (chave) e.preventDefault(); // sem "elástico" da página (fora da tela de senha)
  }, false);
  document.addEventListener('touchend', function (e) {
    if (!chave) return; // tela de senha
    ultimoToque = Date.now();
    if (noturnoLigado) { noturnoManual = false; mostrarNoturno(false); return; }
    var t = e.changedTouches[0], dx = t.clientX - toqueX, dy = t.clientY - toqueY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { // deslizou
      if (dx < 0) { if (!fecharCameras()) abrirRetratos(); }
      else if (!fecharRetratos()) abrirCameras();
      return;
    }
    if (Math.abs(dx) > 15 || Math.abs(dy) > 15 || retratosAbertos) return; // só toque no painel
    if (camerasAbertas) { tocarCamera(t.clientX, t.clientY); return; }
    noturnoManual = true;
    mostrarNoturno(true);
  }, false);

  /* ---------- Tempo ---------- */
  var tempoAtual = null;
  function mostrarTempo(t) {
    if (!t || !t.current) return;
    tempoAtual = t;
    if (typeof t.utc_offset_seconds === 'number') fusoSeg = t.utc_offset_seconds;
    var c = t.current;
    var k = clima(c.weather_code, c.is_day);
    $('agora-icone').innerHTML = icone(k.i);
    $('agora-temp').innerHTML = letreiro(Math.round(c.temperature_2m) + '°');
    $('agora-desc').innerHTML = k.d;

    var dd = t.daily;
    var extra = 'Sensação ' + Math.round(c.apparent_temperature) + '° · Umidade ' + c.relative_humidity_2m + '%';
    if (dd) {
      extra += '<br>Máx ' + Math.round(dd.temperature_2m_max[0]) + '° · Mín ' + Math.round(dd.temperature_2m_min[0]) + '°';
      if (dd.sunrise && dd.sunset) {
        extra += ' · nascer ' + dd.sunrise[0].slice(11, 16) + ' · pôr ' + dd.sunset[0].slice(11, 16);
      }
    }
    $('agora-extra').innerHTML = extra;

    // Próximas horas
    var hh = t.hourly, html = '', agora = agoraLocal(), n = 0, i;
    if (hh) {
      for (i = 0; i < hh.time.length && n < 10; i++) {
        var dt = dataLocal(hh.time[i]);
        if (dt.getTime() < agora.getTime() - 3600000 + 1) continue;
        if (n > 0 && dt.getUTCHours() % 2 !== 0) continue; // de 2 em 2 horas
        var hk = clima(hh.weather_code[i], dt.getUTCHours() >= 6 && dt.getUTCHours() < 19);
        var p = hh.precipitation_probability ? hh.precipitation_probability[i] : 0;
        html += '<div class="h"><div class="rot">' + (n === 0 ? 'agora' : dois(dt.getUTCHours()) + 'h') + '</div>' +
          '<div class="ic">' + icone(hk.i) + '</div><div class="t">' + Math.round(hh.temperature_2m[i]) + '°</div>' +
          '<div class="chuva">' + (p >= 20 ? p + '%' : '') + '</div></div>';
        n++;
      }
    }
    $('horas').innerHTML = html;

    // Próximos dias
    html = '';
    if (dd) {
      for (i = 0; i < dd.time.length && i < 6; i++) {
        var dia = dataLocal(dd.time[i]);
        var dk = clima(dd.weather_code[i], true);
        var pc = dd.precipitation_probability_max ? dd.precipitation_probability_max[i] : 0;
        html += '<div class="d' + (i === 0 ? ' hoje' : '') + '"><div class="rot">' + (i === 0 ? 'hoje' : DIAS_CURTOS[dia.getUTCDay()]) + '</div>' +
          '<div class="ic">' + icone(dk.i) + '</div>' +
          '<div class="t">' + Math.round(dd.temperature_2m_max[i]) + '° <span class="min">' + Math.round(dd.temperature_2m_min[i]) + '°</span></div>' +
          '<div class="chuva">' + (pc >= 20 ? pc + '% chuva' : '') + '</div></div>';
      }
    }
    $('dias').innerHTML = html;
  }

  // Busca o tempo direto no Open-Meteo (mais fresco). Se o iPad não conseguir
  // (certificado/rede), fica com o que veio no data.json.
  var coords = null, vivoOk = false;
  function tempoAoVivo() {
    if (!coords) return;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + coords.lat + '&longitude=' + coords.lon +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
      '&hourly=temperature_2m,weather_code,precipitation_probability' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset' +
      '&timezone=auto&forecast_days=6';
    pegarJSON(url, function (t) { vivoOk = true; mostrarTempo(t); });
  }

  /* ---------- Notícias ---------- */
  var noticias = [], inicio = 0;
  function haQuanto(iso) {
    if (!iso) return '';
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var min = Math.round((agoraMs() - t) / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return 'há ' + min + ' min';
    var h = Math.round(min / 60);
    if (h < 24) return 'há ' + h + ' h';
    return 'há ' + Math.round(h / 24) + ' d';
  }
  // Mostra a partir de "inicio" quantas notícias couberem na tela
  var mostradas = 0;
  function mostrarPagina() {
    var lista = $('lista-noticias'), caixa = $('noticias');
    if (inicio >= noticias.length) inicio = 0;
    lista.innerHTML = '';
    mostradas = 0;
    for (var i = inicio; i < noticias.length; i++) {
      var n = noticias[i], li = document.createElement('li');
      // Miniatura só quando a notícia tem imagem (tamanho fixo no CSS,
      // para a conta de "quantas cabem" não depender do carregamento)
      li.className = n.imagem ? 'com-img' : '';
      li.innerHTML = (n.imagem ? '<img class="mini" src="' + esc(n.imagem) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '') +
        '<div class="texto"><span class="fonte">' + esc(n.fonte) + '</span>' + esc(n.titulo) +
        '<span class="quando">' + haQuanto(n.quando) + '</span></div>';
      lista.appendChild(li);
      if (caixa.scrollHeight > caixa.clientHeight + 1 && mostradas > 0) { lista.removeChild(li); break; }
      mostradas++;
    }
    if (!noticias.length) lista.innerHTML = '<li>Sem notícias no momento.</li>';
    $('noticias-pag').innerHTML = noticias.length ?
      '· ' + (inicio + 1) + (mostradas > 1 ? '–' + (inicio + mostradas) : '') + ' de ' + noticias.length : '';
    lista.className = '';
  }
  function proximaPagina() {
    if (noticias.length > mostradas) {
      $('lista-noticias').className = 'sumindo';
      setTimeout(function () { inicio += mostradas; mostrarPagina(); }, 650);
    }
  }
  window.addEventListener('orientationchange', function () { setTimeout(mostrarPagina, 500); }, false);

  /* ---------- Dólar ---------- */
  function num(v, casas) { return v.toFixed(casas).replace('.', ','); }
  function mostrarDolar(d) {
    if (!d || typeof d.valor !== 'number') { $('dolar').innerHTML = ''; return; }
    var html = 'Dólar <b>R$ ' + num(d.valor, 2) + '</b>';
    if (typeof d.variacao === 'number') {
      var v = d.variacao;
      html += '<span class="var ' + (v > 0 ? 'sobe' : v < 0 ? 'desce' : '') + '">' +
        (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + num(Math.abs(v), 2) + '%</span>';
    }
    $('dolar').innerHTML = html;
  }

  /* ---------- Agenda (iCloud) ---------- */
  // Próximos compromissos, agrupados por dia. Os horários já vêm no fuso da
  // cidade ("2026-11-26T14:00"), então lemos com dataLocal/getUTC*.
  // Mostra quantos couberem no cartão; os outros aparecem nas páginas
  // seguintes (troca junto com as notícias). Some quando a agenda não está
  // configurada.
  var agenda = null, agInicio = 0, agMostrados = 0, agTotal = 0;
  function hm(d) { return dois(d.getUTCHours()) + ':' + dois(d.getUTCMinutes()); }
  function nomeDia(d, hoje) {
    var n = Math.round((d.getTime() - hoje.getTime()) / 86400000);
    if (n <= 0) return 'Hoje';
    if (n === 1) return 'Amanhã';
    return DIAS_CURTOS[d.getUTCDay()] + ', ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()].slice(0, 3) + ' de ' + d.getUTCFullYear();
  }
  function mostrarAgenda() {
    var caixa = $('agenda'), lista = $('lista-agenda');
    if (!agenda) { caixa.style.display = 'none'; return; }
    caixa.style.display = '';
    var agora = agoraLocal();
    var hoje = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()));
    var diaAtual = null, n = 0, i, validos = [];
    for (i = 0; i < agenda.length; i++) { // tira o que já terminou
      var ini0 = dataLocal(agenda[i].inicio), fim0 = dataLocal(agenda[i].fim);
      var fimVale = fim0.getTime() > ini0.getTime() ? fim0.getTime() : ini0.getTime() + 3600000;
      if (fimVale > agora.getTime()) validos.push(agenda[i]);
    }
    agTotal = validos.length;
    if (agInicio >= agTotal) agInicio = 0;
    lista.innerHTML = '';
    for (i = agInicio; i < validos.length; i++) {
      var e = validos[i], ini = dataLocal(e.inicio), fim = dataLocal(e.fim);
      var dia = ini.getTime() < hoje.getTime() ? hoje :
        new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth(), ini.getUTCDate()));
      var rotulo = nomeDia(dia, hoje), cab = null;
      if (rotulo !== diaAtual) {
        cab = document.createElement('div');
        cab.className = 'ag-dia' + (rotulo === 'Hoje' ? '' : ' outro');
        cab.innerHTML = rotulo;
        lista.appendChild(cab);
      }
      var hora, extra = e.local ? esc(e.local) : '', agoraSim = false;
      if (e.dia_todo) {
        hora = '<div class="hr todo">dia<br>todo</div>';
        var ultimo = new Date(fim.getTime() - 86400000);
        if (ultimo.getTime() > dia.getTime()) {
          extra = 'até ' + (Math.round((ultimo.getTime() - hoje.getTime()) / 86400000) === 1 ? 'amanhã' :
            DIAS_CURTOS[ultimo.getUTCDay()] + ', ' + ultimo.getUTCDate()) + (extra ? ' · ' + extra : '');
        }
      } else {
        agoraSim = ini.getTime() <= agora.getTime();
        hora = '<div class="hr">' + (ini.getTime() < dia.getTime() ? '…' : hm(ini)) +
          (fim.getTime() > ini.getTime() ? '<small>' + hm(fim) + '</small>' : '') + '</div>';
      }
      var linha = document.createElement('div');
      linha.className = 'ag-ev' + (agoraSim ? ' agora' : '');
      linha.innerHTML = '<div class="barra"></div>' + hora +
        '<div class="tx"><div class="nome">' + esc(e.titulo) + '</div>' +
        (extra ? '<div class="lugar">' + extra + '</div>' : '') + '</div>';
      lista.appendChild(linha);
      if (caixa.scrollHeight > caixa.clientHeight + 1 && n > 0) { // não coube
        lista.removeChild(linha);
        if (cab) lista.removeChild(cab);
        break;
      }
      if (cab) diaAtual = rotulo;
      n++;
    }
    agMostrados = n;
    if (!n) lista.innerHTML = '<div class="ag-vazio">Nada marcado na agenda.</div>';
    $('agenda-pag').innerHTML = agTotal > n ?
      '· ' + (agInicio + 1) + (n > 1 ? '–' + (agInicio + n) : '') + ' de ' + agTotal : '';
    lista.className = '';
  }
  function proximaPaginaAgenda() {
    if (!agenda || agTotal <= agMostrados) return;
    $('lista-agenda').className = 'sumindo';
    setTimeout(function () { agInicio += agMostrados; mostrarAgenda(); }, 650);
  }
  window.addEventListener('orientationchange', function () { setTimeout(mostrarAgenda, 500); }, false);

  /* ---------- Porta-retratos ---------- */
  // Segunda tela: deslize o painel para a esquerda. Só dois elementos de
  // imagem, reaproveitados (o Safari antigo tem pouca memória); ao voltar
  // para o painel, as imagens são descarregadas.
  var fotos = [], filaFotos = [], retratosAbertos = false, timerTroca = null, camadaA = true;
  function proximaFoto() {
    if (!filaFotos.length) {
      filaFotos = fotos.slice(0);
      for (var i = filaFotos.length - 1; i > 0; i--) { // embaralha
        var j = Math.floor(Math.random() * (i + 1)), t = filaFotos[i];
        filaFotos[i] = filaFotos[j]; filaFotos[j] = t;
      }
    }
    return filaFotos.shift();
  }
  function trocarFoto() {
    var url = proximaFoto();
    pegarTexto(url, function (txt) {
      if (!retratosAbertos) return;
      var bits = abrir(txt);
      if (!bits) return;
      var nova = $(camadaA ? 'foto-a' : 'foto-b'), velha = $(camadaA ? 'foto-b' : 'foto-a');
      var img = new Image(), src = 'data:image/jpeg;base64,' + sjcl.codec.base64.fromBits(bits);
      bits = txt = null;
      img.onload = function () {
        img.onload = img.onerror = null;
        if (!retratosAbertos) return;
        nova.style.backgroundImage = 'url("' + src + '")';
        nova.className = 'foto visivel';
        velha.className = 'foto';
        camadaA = !camadaA;
        src = null;
      };
      img.onerror = function () { img.onload = img.onerror = null; };
      img.src = src;
    });
  }
  function abrirRetratos() {
    if (retratosAbertos) return;
    retratosAbertos = true;
    var r = $('retratos');
    $('retratos-vazio').style.display = fotos.length ? 'none' : 'block';
    r.className = 'ligado';
    $('pontos').className = 'fotos';
    setTimeout(function () { if (retratosAbertos) r.className = 'ligado dentro'; }, 30);
    if (fotos.length) {
      trocarFoto();
      timerTroca = setInterval(trocarFoto, CONFIG.retratosTrocaSeg * 1000);
    }
  }
  function fecharRetratos() {
    if (!retratosAbertos) return false;
    retratosAbertos = false;
    clearInterval(timerTroca);
    var r = $('retratos');
    r.className = 'ligado';
    $('pontos').className = '';
    setTimeout(function () {
      if (retratosAbertos) return;
      r.className = '';
      $('foto-a').style.backgroundImage = $('foto-b').style.backgroundImage = 'none';
      $('foto-a').className = $('foto-b').className = 'foto';
    }, 500);
    return true;
  }

  /* ---------- Câmeras ---------- */
  // Tela à esquerda do painel. As imagens vêm direto do go2rtc que roda
  // em casa (/api/frame.jpeg: uma foto JPEG por pedido), então só aparecem
  // com o iPad no Wi-Fi de casa; nada passa pelo GitHub. Cada câmera pede a
  // próxima foto só quando a anterior chegou, para não acumular pedidos no
  // Safari antigo. Fora desta tela não se baixa nada.
  var camerasAbertas = false, camBase = null, camGeracao = 0, camOrdem = [0, 1, 2], camTimer = null;
  var camUltima = [0, 0, 0], camFalhou = false;
  function urlFrame(base, i) {
    return base + '/api/frame.jpeg?src=' + encodeURIComponent(CONFIG.cameras[i].src) + '&t=' + Date.now();
  }
  // Tenta todos os endereços ao mesmo tempo; o primeiro que der imagem vence.
  function acharBase(ger) {
    var achou = false, erros = 0;
    CONFIG.camerasEnderecos.forEach(function (base) {
      var img = new Image();
      img.onload = function () {
        img.onload = img.onerror = null;
        if (achou || camBase || ger !== camGeracao) return;
        achou = true; camBase = base;
        for (var i = 0; i < CONFIG.cameras.length; i++) puxarCamera(i, ger);
      };
      img.onerror = function () {
        img.onload = img.onerror = null;
        // todos recusaram (fora de casa ou bloqueado): mostra o botão já
        if (++erros === CONFIG.camerasEnderecos.length && !camBase && ger === camGeracao) {
          camFalhou = true;
          estadoCameras();
        }
      };
      img.src = urlFrame(base, 0);
    });
    setTimeout(function () { // nenhum respondeu: tenta de novo daqui a pouco
      if (!achou && ger === camGeracao) {
        estadoCameras();
        acharBase(ger);
      }
    }, 10000);
  }
  function puxarCamera(i, ger) {
    if (ger !== camGeracao) return;
    var img = new Image(), url = urlFrame(camBase, i), fim = false;
    function proxima() {
      if (fim) return;
      fim = true; img.onload = img.onerror = null;
      var grande = camOrdem[0] === i;
      setTimeout(function () { puxarCamera(i, ger); },
        (grande ? CONFIG.camGrandeSeg : CONFIG.camPequenaSeg) * 1000);
    }
    img.onload = function () {
      if (ger !== camGeracao) { fim = true; return; }
      var c = $('cam-' + i);
      c.getElementsByTagName('img')[0].src = url;
      camUltima[i] = Date.now();
      c.className = c.className.replace(/ vivo| tem/g, '') + ' tem vivo';
      proxima();
    };
    img.onerror = proxima;
    setTimeout(proxima, 10000); // não ficou pendurado
    img.src = url;
  }
  function estadoCameras() {
    if (!camerasAbertas) return;
    var agora = Date.now(), vivas = 0;
    for (var i = 0; i < CONFIG.cameras.length; i++) {
      var c = $('cam-' + i), viva = agora - camUltima[i] < CONFIG.camSemSinalSeg * 1000;
      if (viva) vivas++;
      else {
        c.className = c.className.replace(/ vivo/g, '');
        c.getElementsByTagName('div')[1].innerHTML = camUltima[i] ? 'sem sinal' : (camBase ? 'conectando…' : 'fora de casa');
      }
    }
    var e = $('cam-estado');
    if (!camBase) {
      e.className = 'alerta';
      e.innerHTML = 'as imagens não abrem aqui dentro.';
      camFalhou = true;
      if (!/sem-base/.test($('cameras').className)) $('cameras').className += ' sem-base';
    } else {
      e.className = vivas < CONFIG.cameras.length ? 'alerta' : '';
      e.innerHTML = 'ao vivo · ' + vivas + ' de ' + CONFIG.cameras.length + ' câmeras';
    }
  }
  function posicionarCameras() {
    var classes = ['grande', 'p1', 'p2'];
    for (var k = 0; k < camOrdem.length; k++) {
      var c = $('cam-' + camOrdem[k]);
      c.className = 'cam ' + classes[k] + (/ tem/.test(c.className) ? ' tem' : '') + (/ vivo/.test(c.className) ? ' vivo' : '');
    }
  }
  // Toque numa câmera pequena: ela vira a grande.
  function tocarCamera(x, y) {
    for (var k = 1; k < camOrdem.length; k++) {
      var r = $('cam-' + camOrdem[k]).getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        var t = camOrdem[0]; camOrdem[0] = camOrdem[k]; camOrdem[k] = t;
        posicionarCameras();
        return;
      }
    }
  }
  function abrirCameras() {
    if (camerasAbertas) return;
    camerasAbertas = true;
    camGeracao++;
    for (var i = 0; i < CONFIG.cameras.length; i++) {
      $('cam-' + i).getElementsByTagName('span')[0].innerHTML = esc(CONFIG.cameras[i].nome);
      camUltima[i] = 0;
    }
    posicionarCameras();
    estadoCameras();
    $('cam-estado').className = ''; $('cam-estado').innerHTML = 'procurando as câmeras…';
    var c = $('cameras');
    c.className = 'ligado';
    $('pontos').className = 'cameras';
    setTimeout(function () { if (camerasAbertas) c.className = 'ligado dentro' + (camFalhou && !camBase ? ' sem-base' : ''); }, 30);
    if (camBase) for (i = 0; i < CONFIG.cameras.length; i++) puxarCamera(i, camGeracao);
    else acharBase(camGeracao);
    camTimer = setInterval(estadoCameras, 2000);
  }
  function fecharCameras() {
    if (!camerasAbertas) return false;
    camerasAbertas = false;
    camGeracao++; // para os pedidos em andamento
    clearInterval(camTimer);
    var c = $('cameras');
    c.className = 'ligado';
    $('pontos').className = '';
    setTimeout(function () {
      if (camerasAbertas) return;
      c.className = '';
      for (var i = 0; i < CONFIG.cameras.length; i++) {
        var el = $('cam-' + i);
        el.getElementsByTagName('img')[0].removeAttribute('src');
        el.className = el.className.replace(/ vivo| tem/g, '');
        el.getElementsByTagName('div')[1].innerHTML = 'conectando…';
      }
    }, 500);
    return true;
  }

  /* ---------- Senha ----------
     O site é público, mas só mostra a tela de senha: dados.txt e as fotos
     vão cifrados (AES-CCM). A chave sai da senha (PBKDF2, igual ao
     scripts/gerar_dados.py) e fica guardada no iPad. */
  var SAL = 'ipad-antigo-painel', ITERACOES = 20000, CHAVE_LS = 'painelChave';
  var chave = null, aes = null;
  function usarChave(hex) { chave = hex; aes = new sjcl.cipher.aes(sjcl.codec.hex.toBits(hex)); }
  // base64(nonce de 12 bytes + cifrado + etiqueta) -> bits, ou null se a senha não bate
  function abrir(txt) {
    try {
      var b = sjcl.codec.base64.toBits(txt.replace(/\s/g, ''));
      return sjcl.mode.ccm.decrypt(aes, sjcl.bitArray.bitSlice(b, 96), sjcl.bitArray.bitSlice(b, 0, 96), [], 128);
    } catch (e) { return null; }
  }
  function lerChave() { try { return localStorage.getItem(CHAVE_LS); } catch (e) { return null; } }
  function guardarChave(hex) { try { if (hex) localStorage.setItem(CHAVE_LS, hex); else localStorage.removeItem(CHAVE_LS); } catch (e) {} }
  function trancar(msg) {
    chave = aes = null;
    guardarChave(null);
    fecharRetratos();
    fecharCameras();
    document.documentElement.className = 'trancado';
    $('entrada-msg').innerHTML = msg || '';
    $('entrada-botao').disabled = false;
  }
  function entrar(e) {
    if (e) e.preventDefault();
    var senha = $('entrada-senha').value;
    if (!senha) return false;
    $('entrada-botao').disabled = true;
    $('entrada-msg').innerHTML = 'Verificando…';
    // deixa a mensagem aparecer antes da conta (alguns segundos no iPad 2)
    setTimeout(function () {
      var bits = sjcl.misc.pbkdf2(senha, sjcl.codec.utf8String.toBits(SAL), ITERACOES, 128);
      usarChave(sjcl.codec.hex.fromBits(bits));
      pegarTexto('dados.txt', function (txt, data) {
        if (!usarDados(txt, data)) { trancar('Senha incorreta.'); return; }
        guardarChave(chave);
        $('entrada-senha').value = '';
        $('entrada-senha').blur();
        document.documentElement.className = '';
      }, function () { trancar('Sem conexão. Tente de novo.'); });
    }, 50);
    return false;
  }
  $('entrada').onsubmit = entrar;

  /* ---------- Dados (dados.txt, gerado e cifrado pelo GitHub Actions) ---------- */
  function usarDados(txt, cabecalhoData) {
    var bits = abrir(txt), d = null;
    if (bits) { try { d = JSON.parse(sjcl.codec.utf8String.fromBits(bits)); } catch (e) {} }
    if (!d) return false;
    mostrarDados(d, cabecalhoData);
    return true;
  }
  function carregarDados() {
    if (!chave) return;
    pegarTexto('dados.txt', function (txt, data) {
      if (!usarDados(txt, data)) trancar('A senha mudou. Digite a nova.');
    }, function () {
      $('rodape').className = 'alerta';
      $('atualizado').innerHTML = 'sem conexão — tentando de novo';
    });
  }
  function mostrarDados(d, cabecalhoData) {
    var srv = cabecalhoData ? Date.parse(cabecalhoData) : NaN;
    if (!isNaN(srv)) { var dif = srv - Date.now(); ajuste = Math.abs(dif) > 30000 ? dif : 0; }
    if (d.latitude !== undefined) coords = { lat: d.latitude, lon: d.longitude };
    $('cidade').innerHTML = esc(d.cidade || '');
    if (!vivoOk) mostrarTempo(d.tempo);
    mostrarDolar(d.dolar);
    agenda = d.agenda || null;
    mostrarAgenda();
    if (d.noticias && d.noticias.length) {
      var primeira = !noticias.length;
      noticias = d.noticias;
      if (primeira) mostrarPagina();
    }
    if (d.fotos) {
      fotos = d.fotos; filaFotos = [];
      // Abrir o endereço com #fotos mostra o porta-retratos logo (para testar)
      if (primeiraVez && location.hash === '#fotos') setTimeout(abrirRetratos, 2000);
    }
    var ger = Date.parse(d.gerado_em);
    var velho = !isNaN(ger) && (agoraMs() - ger) > 3 * 3600000;
    $('rodape').className = velho ? 'alerta' : '';
    $('atualizado').innerHTML = 'notícias ' + haQuanto(d.gerado_em);
    if (primeiraVez) { primeiraVez = false; tempoAoVivo(); }
  }
  var primeiraVez = true;

  tique();
  var guardada = lerChave();
  if (guardada) {
    usarChave(guardada); document.documentElement.className = ''; carregarDados();
    // Abrir o endereço com #cameras mostra as câmeras logo (para testar)
    if (location.hash === '#cameras') setTimeout(abrirCameras, 1500);
  }
  else trancar();
  setInterval(carregarDados, CONFIG.recarregarDadosMin * 60000);
  setInterval(tempoAoVivo, CONFIG.tempoAoVivoMin * 60000);
  setInterval(proximaPagina, CONFIG.trocaNoticiasSeg * 1000);
  setInterval(proximaPaginaAgenda, CONFIG.trocaNoticiasSeg * 1000);
  setTimeout(function () { location.reload(); }, CONFIG.recarregarPaginaHoras * 3600000);
})();
