var e=`multicor`,t=`pt-BR`,n={title:`Impressão multicor`,order:42,group:`workshop`},r=[{depth:1,text:`Impressão multicor`,slug:`user-content-impressão-multicor`},{depth:2,text:`Como simular uma impressão multicor`,slug:`user-content-como-simular-uma-impressão-multicor`},{depth:2,text:`Exemplo: peça de 50 g com 3 cores`,slug:`user-content-exemplo-peça-de-50-g-com-3-cores`},{depth:2,text:`Como reduzir a perda`,slug:`user-content-como-reduzir-a-perda`},{depth:2,text:`Erros comuns no multicor`,slug:`user-content-erros-comuns-no-multicor`}],i=`<h1 id="user-content-impressão-multicor">Impressão multicor</h1>
<p>Trocar de cor gasta filamento na purga e na torre de prime. O simulador (AMS, CFS, ACE ou MMU) mostra quanto isso custa e quanto você economiza imprimindo várias peças juntas.</p>
<p><img src="wiki/pt-BR/multicor.webp" alt="simulador multicor com cores, trocas e desperdício"></p>
<h2 id="user-content-como-simular-uma-impressão-multicor">Como simular uma impressão multicor</h2>
<ol>
<li>Na calculadora FDM, informe o peso e o custo por kg em <strong>Material</strong>.</li>
<li>Abra o <strong>Simulador Multi-Cor (AMS / CFS / ACE / MMU)</strong>.</li>
<li>Informe <strong>Cores</strong>, <strong>Trocas</strong>, <strong>Purga/Troca (g)</strong>, <strong>Torre Prime (g)</strong> e <strong>Peças na Mesa</strong>.</li>
<li>Leia <strong>Desperdício na Mesa</strong>, <strong>Peso Real por Peça</strong> e a comparação entre uma peça e a mesa cheia.</li>
<li>Toque em <strong>Aplicar … g na Calculadora</strong>.</li>
</ol>
<p>O botão preenche o peso por peça e a quantidade. Confira os dois campos antes de fechar o preço.</p>
<h2 id="user-content-exemplo-peça-de-50-g-com-3-cores">Exemplo: peça de 50 g com 3 cores</h2>
<p>40 trocas de 1,2 g, torre de 12 g, filamento a R$ 125 por kg.</p>
<table>
<thead>
<tr>
<th>Peças na mesa</th>
<th>Desperdício por peça</th>
<th>Peso real por peça</th>
<th>Custo do filamento por peça</th>
</tr>
</thead>
<tbody>
<tr>
<td>1</td>
<td>60 g</td>
<td>110 g</td>
<td>R$ 13,75</td>
</tr>
<tr>
<td>6</td>
<td>10 g</td>
<td>60 g</td>
<td>R$ 7,50</td>
</tr>
</tbody>
</table>
<p>Com 6 peças, cada uma economiza R$ 6,25, ou 45,5%.</p>
<h2 id="user-content-como-reduzir-a-perda">Como reduzir a perda</h2>
<p>Imprima várias peças na mesma mesa, ordene as cores para trocar menos e ajuste a purga no fatiador.</p>
<h2 id="user-content-erros-comuns-no-multicor">Erros comuns no multicor</h2>
<ul>
<li>Contar só o peso da peça e esquecer a purga.</li>
<li>Informar as trocas de uma peça para a mesa inteira sem conferir no fatiador.</li>
<li>Não revisar a quantidade depois de aplicar.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};