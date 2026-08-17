-- Textos iniciais do site, nos três idiomas.
-- Depois de publicado, edite tudo isto em /admin → Ajustes do site.
-- "OR IGNORE" garante que esta migração nunca sobrescreva o que você já escreveu.

INSERT OR IGNORE INTO settings (key, value) VALUES
 ('contact_email',   'gitasimulations@gmail.com'),
 ('company_name',    'Gita Simulations'),
 ('hero_kicker_pt',  'Transmissão recebida'),
 ('hero_kicker_en',  'Incoming transmission'),
 ('hero_kicker_zh',  '接收到信号'),
 ('hero_title_pt',   'Simulação de engenharia pronta para rodar hoje'),
 ('hero_title_en',   'Engineering simulation you can run today'),
 ('hero_title_zh',   '今天就能运行的工程仿真软件'),
 ('hero_text_pt',    'Solucionadores compilados, entregues em pacote .tar.gz com README, exemplos e verificação de integridade. Compre, baixe e rode na sua máquina — sem nuvem obrigatória, sem assinatura.'),
 ('hero_text_en',    'Compiled solvers delivered as a .tar.gz package with README, examples and an integrity checksum. Buy, download and run on your own machine — no forced cloud, no subscription.'),
 ('hero_text_zh',    '编译好的求解器以 .tar.gz 包交付，内含 README、示例与校验和。购买后即可下载，在本地运行——无需上云，无需订阅。'),
 ('about_pt',        'A Gita Simulations desenvolve solucionadores numéricos para dinâmica de fluidos, mecânica estrutural e transferência de calor. Cada pacote é distribuído com código de exemplo, dados de validação e instruções de instalação.'),
 ('about_en',        'Gita Simulations builds numerical solvers for fluid dynamics, structural mechanics and heat transfer. Every package ships with example cases, validation data and install instructions.'),
 ('about_zh',        'Gita Simulations 开发用于流体动力学、结构力学与传热的数值求解器。每个软件包均附带示例算例、验证数据和安装说明。'),
 ('usd_rate',        '5.40');
