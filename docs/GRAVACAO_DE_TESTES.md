# Gravar uma sessão de teste

Na versão Web, o botão **Gravar teste** aparece após iniciar o jogo. A captura acontece no próprio navegador; esta versão não envia vídeo ou áudio automaticamente a um servidor nem estabelece acompanhamento contínuo com a IA.

1. Abra **Gravar teste** e mantenha **Incluir meu microfone** marcado se quiser comentar em voz alta.
2. Clique em **Iniciar gravação**. Na janela do navegador, escolha a aba do jogo e habilite o compartilhamento do áudio da aba, quando essa opção existir.
3. Autorize o microfone. Se você cancelar uma das permissões solicitadas, a gravação não começa e as capturas já abertas são encerradas.
4. Jogue e fale sobre o que observa. **Marcar erro** ou **F8** acrescenta o instante ao relatório, sem abrir uma caixa de texto.
5. Clique em **Parar**. Salve o vídeo e o relatório de marcações. Anexe o vídeo à conversa para que o teste seja analisado.

Os arquivos só ficam disponíveis depois que a gravação termina. Salve-os antes de recarregar/fechar a aba. Uma nova gravação concluída substitui os links da anterior. Cada trecho termina automaticamente aos 15 minutos ou aproximadamente 240 MiB para limitar o uso de memória; você pode iniciar outro trecho em seguida.

Captura de tela exige HTTPS (ou uma origem local de desenvolvimento compatível), interação do usuário e permissão a cada sessão. Suporte a áudio da aba, microfone, formato de vídeo e captura em dispositivos móveis varia por navegador. O botão informa quando a função está indisponível; isso não impede jogar. Não há captura de webcam.

O vídeo reúne a tela selecionada e, quando autorizado, seu microfone. Se o navegador fornecer áudio da aba, ele é combinado com o microfone sem monitoramento local adicional. A captura de áudio do jogo pode não estar disponível ao escolher uma janela ou tela inteira.

O relatório JSON contém versão, duração, presença das fontes de áudio, instantes marcados e erros JavaScript observados durante a gravação. Ele não inclui senhas, cookies, o conteúdo integral do save ou arquivos do computador.

## Limite de verificação

A negociação real de permissões, a gravação de áudio e a reprodução do arquivo final precisam ser testadas na URL publicada com o navegador e o microfone do usuário. Testes locais da lógica de captura não comprovam compatibilidade com todos os dispositivos.

Referências: [Screen Capture API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), [getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
