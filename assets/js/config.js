/* Conexão pública com o backend (Neon). Nada aqui é segredo:
   quem protege os dados são as regras de acesso do banco (só o admin altera),
   e a função de fotos confere o login antes de gravar qualquer arquivo. */
window.TOP3_CONFIG = {
  dataApiUrl: 'https://ep-falling-frog-aqpr4l8t.apirest.c-8.us-east-1.aws.neon.tech/neondb/rest/v1',
  authUrl: 'https://ep-falling-frog-aqpr4l8t.neonauth.c-8.us-east-1.aws.neon.tech/neondb/auth',
  fotosUrl: 'https://br-twilight-flower-aqe55yzb-fotos.compute.c-8.us-east-1.aws.neon.tech',
  whatsappPadrao: '5513997603462'
};
