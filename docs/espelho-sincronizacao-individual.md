# Sincronização individual do espelho — 05/11/2026

O alvo da sincronização é sempre o servidor cujo espelho está aberto. No perfil
Servidor (e demais perfis pessoais), corresponde à pessoa logada, independentemente
de outro ID informado na URL. Nos perfis com consulta a terceiros, corresponde
à seleção validada no escopo de acesso. Sem seleção válida, não há sincronização.
O usuário solicitante é utilizado apenas para autorização e auditoria; não define
o alvo quando consulta o espelho de outra pessoa.

O fluxo de login e espelho exige uma matrícula não vazia e usa o modo
`somenteServidorSelecionado`. Mesmo se um provider retornar outra pessoa por
engano, o filtro antes da persistência impede gravar seus dados. Cadastro,
vínculos, afastamentos, férias, chefias e substituições são filtrados pela matrícula.
Chefias e substituições também recebem a matrícula nos binds Oracle.

Os catálogos necessários são limitados às referências dessa pessoa: suas lotações
e a cadeia de pais, seus cargos e os tipos dos seus afastamentos. A correção dos
pais das unidades usa os mesmos códigos limitados. O calendário considera os
eventos nacionais e os eventos da localidade/unidade aplicável. Acesso ao espelho
não executa carga de empresas nem atualização integral dos catálogos.
Também não consolida unidades duplicadas, operação administrativa que poderia
mover vínculos de outros servidores.

Os afastamentos e as férias usam uma única consulta SARH por execução.
O marcador de sincronização é separado por matrícula e contém a data de conclusão.
Um cálculo anterior à sincronização não é reutilizado, mesmo que recente. Quando
a sincronização ainda é válida, outra competência pode ser recalculada com esses
dados. Toda nova sincronização concluída exige cálculo posterior; falhas impedem
o recálculo. Login e espelho continuam usando a exclusão distribuída por matrícula.

Validação local: 169 testes em 23 arquivos, TypeScript e lint aprovados. Os testes
cobrem perfil pessoal, administrador/chefia selecionando terceiros, ausência de
seleção, provider retornando matrículas misturadas, referências de unidades irmãs
e descendentes, matrícula ausente, calendário de outra unidade, ordem da
sincronização/recálculo e invalidação de cálculo anterior à sincronização.

Publicação: `prod_20261105_espelho_individual`. A execução real de AM200401
processou 75 registros, com somente essa matrícula nos registros pessoais e sem
erros ou conflitos. A auditoria confirmou sincronização concluída em 05/11/2026
às 10h26min52s e recálculo concluído às 10h26min55s (Manaus).
As férias de 03/11 a 18/11 continuaram corretas nos 16 dias no espelho e nos dados
do PDF, sem movimentos de débito no período. PostgreSQL, Redis, web e os workers
envolvidos foram conferidos após a publicação.
