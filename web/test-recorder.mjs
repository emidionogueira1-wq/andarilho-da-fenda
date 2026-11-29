/* Local playtest capture. No upload, transcription service, or background capture. */
export class PlaytestRecorder {
  constructor(options = {}) {
    this.media = options.media || globalThis.navigator?.mediaDevices;
    this.Recorder = options.Recorder || globalThis.MediaRecorder;
    this.Stream = options.Stream || globalThis.MediaStream;
    this.Audio = Object.hasOwn(options, 'Audio') ? options.Audio : (globalThis.AudioContext || globalThis.webkitAudioContext);
    this.now = options.now || (() => performance.now());
    this.onChange = options.onChange || (() => {});
    this.onComplete = options.onComplete || (() => {});
    this.gameAudio = options.gameAudio || (() => globalThis.__riftGameAudio?.());
    this.maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes > 0 ? Math.floor(options.maxBytes) : 240 * 1024 * 1024;
    this.streams = [];
    this.nodes = [];
    this.endListeners = [];
    this.events = [];
    this.chunks = [];
    this.bytes = 0;
    this.state = 'idle';
    this.generation = 0;
  }
  supported() {
    return Boolean(typeof this.media?.getDisplayMedia === 'function' && this.Recorder && this.Stream);
  }
  _acceptStream(stream, generation) {
    // getDisplayMedia/getUserMedia cannot be aborted while their prompts wait.
    // A late grant must be stopped, not adopted by a later recording session.
    if (generation !== this.generation) {
      for (const track of stream.getTracks()) { try { track.stop(); } catch {} }
      return false;
    }
    this.streams.push(stream);
    return true;
  }
  async start({ microphone = true } = {}) {
    if (this.state !== 'idle') return;
    if (!this.supported()) throw new Error('Este navegador não oferece gravação de tela. Tente a versão de computador do Chrome ou Edge.');
    const generation = ++this.generation;
    this.state = 'requesting';
    this.chunks = [];
    this.events = [];
    this.bytes = 0;
    this.duration = undefined;
    this.limitExceeded = false;
    this.failedMessage = '';
    this.reason = 'manual';
    try {
      this.onChange(this.state);
      // First asynchronous media request after the user's explicit click.
      const screen = await this.media.getDisplayMedia({
        video: { frameRate: 30, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true, preferCurrentTab: true
      });
      if (!this._acceptStream(screen, generation)) return;
      const video = screen.getVideoTracks().filter(track => track.readyState === 'live');
      if (!video.length) throw new Error('O compartilhamento da tela foi encerrado.');
      for (const track of video) {
        const ended = () => {
          if (generation === this.generation) this.stop('compartilhamento encerrado');
        };
        track.addEventListener('ended', ended, { once: true });
        this.endListeners.push([track, ended]);
      }
      let mic;
      if (microphone) {
        if (!this.media.getUserMedia) throw new Error('Captura de microfone indisponível.');
        mic = await this.media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
        if (!this._acceptStream(mic, generation)) return;
        if (!mic.getAudioTracks().some(track => track.readyState === 'live')) throw new Error('O microfone não forneceu áudio ativo.');
      }
      if (video.some(track => track.readyState !== 'live')) throw new Error('O compartilhamento da tela foi encerrado.');
      let gameTracks = screen.getAudioTracks().filter(track => track.readyState === 'live');
      if (!gameTracks.length) {
        // The 2D game's own audio mix is available even when the browser omits
        // tab audio. Clone tracks so ending a recording never stops game audio.
        const ownTracks = this.gameAudio?.()?.getAudioTracks?.().filter(track => track.readyState === 'live') || [];
        if (ownTracks.length) {
          const owned = new this.Stream(ownTracks.map(track => track.clone()));
          this.streams.push(owned); gameTracks = owned.getAudioTracks();
        }
      }
      const micTracks = mic?.getAudioTracks().filter(track => track.readyState === 'live') || [];
      const audioSources = [
        ...(gameTracks.length ? [{ tracks: gameTracks, microphone: false }] : []),
        ...(micTracks.length ? [{ tracks: micTracks, microphone: true }] : [])
      ];
      let audioTracks = [];
      let mixed = false;
      let gameAudio = false;
      if (audioSources.length > 1 && this.Audio) {
        this.audioContext = new this.Audio();
        await this.audioContext.resume();
        if (generation !== this.generation) return;
        const destination = this.audioContext.createMediaStreamDestination();
        this.streams.push(destination.stream);
        for (const input of audioSources) {
          const source = this.audioContext.createMediaStreamSource(new this.Stream(input.tracks));
          const gain = this.audioContext.createGain();
          // Combined full-scale inputs stay within unity gain; favor narration.
          gain.gain.value = input.microphone ? 0.75 : 0.25;
          this.nodes.push(source, gain);
          source.connect(gain).connect(destination);
        }
        audioTracks = destination.stream.getAudioTracks();
        mixed = true;
        gameAudio = true;
      } else if (audioSources.length) {
        // Without a mixer, keep the requested microphone and report the omission.
        audioTracks = micTracks.length ? micTracks : gameTracks;
        gameAudio = micTracks.length === 0 && gameTracks.length > 0;
      }
      const merged = new this.Stream([...video, ...audioTracks]);
      const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
        .find(type => typeof this.Recorder.isTypeSupported === 'function' && this.Recorder.isTypeSupported(type));
      const settings = { videoBitsPerSecond: 2500000, audioBitsPerSecond: 128000 };
      if (mimeType) settings.mimeType = mimeType;
      const nativeRecorder = new this.Recorder(merged, settings);
      this.recorder = nativeRecorder;
      nativeRecorder.ondataavailable = event => {
        if (generation !== this.generation || !['recording', 'stopping'].includes(this.state) || !event.data?.size) return;
        if (this.limitExceeded) return;
        if (this.bytes + event.data.size > this.maxBytes) {
          // A delayed browser chunk can exceed a timeslice. Do not retain an
          // unbounded buffer or present an incomplete container as a valid video.
          this.limitExceeded = true;
          this.chunks = [];
          this.bytes = 0;
          this.reason = 'limite de memória excedido';
          this.stop(this.reason);
          return;
        }
        this.chunks.push(event.data);
        this.bytes += event.data.size;
        // Leave room for the final dataavailable event before the hard ceiling.
        if (this.bytes >= Math.max(1, Math.floor(this.maxBytes * 0.9))) this.stop('limite de tamanho');
      };
      nativeRecorder.onerror = event => {
        if (generation !== this.generation) return;
        this.mark('erro de gravação', { message: String(event.error?.message || 'Falha no gravador').slice(0, 500) });
        this.stop('erro de gravação');
      };
      nativeRecorder.onstop = () => {
        if (generation === this.generation) this.finish();
      };
      this.started = this.now();
      this.startedAt = new Date().toISOString();
      this.audioInfo = { microphone: micTracks.length > 0, gameAudio, gameAudioAvailable: gameTracks.length > 0, mixed };
      nativeRecorder.start(1000);
      this.state = 'recording';
      this.onChange(this.state, this.audioInfo);
    } catch (error) {
      if (generation !== this.generation) return;
      this.cleanup();
      throw error;
    }
  }
  elapsed() { return this.state === 'recording' ? Math.max(0, (this.now() - this.started) / 1000) : 0; }
  mark(kind = 'marcação do jogador', data = {}) {
    if (this.state !== 'recording' || this.events.length >= 500) return;
    this.events.push({ seconds: Number(this.elapsed().toFixed(2)), kind, ...data });
  }
  stop(reason = 'manual') {
    if (this.state === 'requesting') {
      this.reason = reason;
      this.cleanup();
      return;
    }
    if (this.state !== 'recording') return;
    this.duration = this.elapsed();
    this.reason = reason;
    this.state = 'stopping';
    this.onChange(this.state);
    try {
      if (this.recorder.state !== 'inactive') this.recorder.stop();
      // An already inactive recorder can still owe dataavailable and stop
      // events after a native error. Only onstop is allowed to finalize it.
    } catch (error) {
      this.failedMessage = String(error.message || error).slice(0, 500);
      this.reason = 'erro ao encerrar gravação';
      this.finish();
    } finally {
      this._releaseMedia();
    }
  }
  finish() {
    if (this.state !== 'stopping' && this.state !== 'recording') return;
    const duration = this.duration ?? Math.max(0, (this.now() - this.started) / 1000);
    const mimeType = this.recorder?.mimeType || this.chunks[0]?.type || 'video/webm';
    const blob = new Blob(this.limitExceeded || this.failedMessage ? [] : this.chunks, { type: mimeType });
    const report = {
      game: 'Andarilho da Fenda', version: globalThis.document?.documentElement?.dataset?.gameVersion || '0.2.0-dev', startedAt: this.startedAt,
      durationSeconds: Number(duration.toFixed(2)), endReason: this.reason,
      audio: this.audioInfo, events: [...this.events], limitExceeded: this.limitExceeded,
      maxRetainedBytes: this.maxBytes, error: this.failedMessage || undefined
    };
    this.cleanup(false);
    this.onChange(this.state);
    this.onComplete({ blob, report, extension: mimeType.includes('mp4') ? 'mp4' : 'webm' });
  }
  _releaseMedia() {
    for (const [track, listener] of this.endListeners) track.removeEventListener?.('ended', listener);
    this.endListeners = [];
    const tracks = new Set(this.streams.flatMap(stream => stream.getTracks()));
    this.streams = [];
    for (const track of tracks) { try { track.stop(); } catch {} }
    for (const node of this.nodes) { try { node.disconnect(); } catch {} }
    this.nodes = [];
    if (this.audioContext) {
      try { this.audioContext.close()?.catch?.(() => {}); } catch {}
    }
    this.audioContext = null;
  }
  cleanup(notify = true) {
    // Also invalidates media promises and callbacks from abandoned sessions.
    ++this.generation;
    const nativeRecorder = this.recorder;
    this.recorder = null;
    if (nativeRecorder) {
      nativeRecorder.ondataavailable = null;
      nativeRecorder.onerror = null;
      nativeRecorder.onstop = null;
      if (nativeRecorder.state !== 'inactive') { try { nativeRecorder.stop(); } catch {} }
    }
    this._releaseMedia();
    this.chunks = [];
    this.events = [];
    this.bytes = 0;
    this.state = 'idle';
    if (notify) this.onChange(this.state);
  }
}


if (typeof document !== 'undefined' && document.querySelector('#test-tools')) {
  const el = id => document.getElementById(id);
  const panel = el('record-panel');
  const status = el('record-status');
  let objectURLs = [];
  let timer;
  const focusGame = () => (el('game') || el('canvas'))?.focus();
  const recorder = new PlaytestRecorder({
    onChange(state, audioInfo) {
      el('record-start').disabled = state !== 'idle';
      el('record-mic').disabled = state !== 'idle';
      el('record-stop').hidden = state !== 'recording';
      el('record-mark').hidden = state !== 'recording';
      if (state === 'requesting') status.textContent = 'Escolha a aba do jogo e autorize o microfone, se marcado.';
      if (state === 'recording') {
        panel.open = false;
        status.textContent = audioInfo.microphone ? 'Tela e microfone em gravação.' : 'Tela em gravação; microfone desligado.';
        if (!audioInfo.gameAudio) status.textContent += audioInfo.gameAudioAvailable ? ' Sem mistura de áudio disponível: o vídeo terá somente a sua voz.' : ' O navegador não compartilhou o áudio do jogo.';
        focusGame();
        timer = setInterval(() => {
          const seconds = Math.floor(recorder.elapsed());
          el('record-summary').textContent = `● Gravando ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
          if (seconds >= 15 * 60) recorder.stop('trecho de 15 minutos concluído');
        }, 250);
      } else if (state === 'stopping' || state === 'idle') {
        clearInterval(timer);
        el('record-summary').textContent = state === 'stopping' ? 'Preparando vídeo…' : 'Gravar teste';
      }
    },
    onComplete({ blob, report, extension }) {
      panel.open = true;
      if (!blob.size) {
        status.textContent = report.limitExceeded ? 'O navegador excedeu o limite de memória. A captura foi encerrada e não gerou um vídeo completo; grave um trecho menor.' : (report.error ? 'O gravador falhou ao encerrar. A tela e o microfone foram desligados; nenhum vídeo completo foi criado.' : 'Não foram capturados dados de vídeo. Nenhum arquivo foi criado.');
        return;
      }
      for (const url of objectURLs) URL.revokeObjectURL(url);
      const stamp = new Date().toISOString().slice(0,19).replace(/[:T]/g, '-');
      const videoURL = URL.createObjectURL(blob);
      const reportURL = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
      objectURLs = [videoURL, reportURL];
      el('record-video').href = videoURL;
      el('record-video').download = `andarilho-teste-${stamp}.${extension}`;
      el('record-report').href = reportURL;
      el('record-report').download = `andarilho-marcacoes-${stamp}.json`;
      el('record-results').hidden = false;
      status.textContent = `Gravação concluída (${(blob.size / 1048576).toFixed(1)} MB). Salve o vídeo antes de fechar ou recarregar esta página. Depois, anexe-o à conversa para análise.`;
    }
  });
  el('record-start').addEventListener('click', () => {
    recorder.start({ microphone: el('record-mic').checked }).catch(error => {
      status.textContent = error.name === 'NotAllowedError' ? 'A captura não foi autorizada. Nenhuma gravação foi iniciada.' : `Não foi possível gravar: ${error.message}`;
    });
  });
  el('record-stop').addEventListener('click', () => { recorder.stop(); focusGame(); });
  const mark = () => { recorder.mark(); status.textContent = `Erro marcado em ${recorder.elapsed().toFixed(1)} s. Descreva o que aconteceu pelo microfone.`; focusGame(); };
  el('record-mark').addEventListener('click', mark);
  document.addEventListener('keydown', event => {
    if (event.code === 'F8' && recorder.state === 'recording') { event.preventDefault(); mark(); }
  });
  window.addEventListener('error', event => recorder.mark('erro JavaScript', { message: String(event.message).slice(0, 500) }));
  window.addEventListener('unhandledrejection', event => recorder.mark('erro assíncrono', { message: String(event.reason?.message || event.reason).slice(0, 500) }));
  window.addEventListener('beforeunload', event => {
    if (recorder.state !== 'idle' || objectURLs.length) { event.preventDefault(); event.returnValue = ''; }
  });
  window.addEventListener('pagehide', () => recorder.cleanup());
  if (!recorder.supported()) {
    el('record-start').disabled = true;
    status.textContent = 'A gravação não está disponível neste navegador. Você pode jogar normalmente.';
  }
}
