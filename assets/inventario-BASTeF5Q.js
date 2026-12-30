var e=`inventario`,t=`en-US`,n={title:`Inventory`,order:41,group:`workshop`,tourId:`inventario-bobinas`},r=[{depth:1,text:`Inventory`,slug:`user-content-inventory`},{depth:2,text:`How to register a spool`,slug:`user-content-how-to-register-a-spool`},{depth:2,text:`Deducting filament`,slug:`user-content-deducting-filament`},{depth:2,text:`Spool tracking example`,slug:`user-content-spool-tracking-example`},{depth:2,text:`Common stock mistakes`,slug:`user-content-common-stock-mistakes`}],i=`<h1 id="user-content-inventory">Inventory</h1>
<p>The stock shows how much filament is left on each spool and warns you when it is running out. That way you know whether you can take an order before you start printing.</p>
<p><img src="wiki/en-US/estoque.webp" alt="spool shelf with remaining weight"></p>
<h2 id="user-content-how-to-register-a-spool">How to register a spool</h2>
<ol>
<li>Open <strong>My Workshop</strong> and the <strong>Stock</strong> tab.</li>
<li>Select <strong>Add spool</strong>. In the <strong>Shelf</strong> view, the button is <strong>New Spool</strong>.</li>
<li>Enter the color, finish, material and brand.</li>
<li>In <strong>Colors in strand</strong>, choose <strong>Single Color</strong>, <strong>Dual Color</strong> or <strong>Tri Color</strong>.</li>
<li>Enter <strong>Current weight (g)</strong>, <strong>Original weight (g)</strong>, <strong>Cost per kg</strong> and <strong>Item status</strong>: <strong>In stock</strong>, <strong>On the way</strong> or <strong>Empty</strong>.</li>
</ol>
<p><img src="wiki/en-US/carretel-tri.webp" alt="three-color spool in the registration form"></p>
<p>Switch between <strong>Management</strong>, with filters and totals, and <strong>Shelf</strong>, with cards.</p>
<h2 id="user-content-deducting-filament">Deducting filament</h2>
<p>Saving a calculation does not deduct anything. After printing, use <strong>Deduct …g and reduce inventory</strong> in the calculator results. If the spool weighs differently from what is recorded, update it with the scale in the <a href="#user-content-maker-toolbox">Maker Toolbox</a>.</p>
<h2 id="user-content-spool-tracking-example">Spool tracking example</h2>
<table>
<thead>
<tr>
<th>Moment</th>
<th>Remaining weight</th>
</tr>
</thead>
<tbody>
<tr>
<td>New spool</td>
<td>1,000 g</td>
</tr>
<tr>
<td>After a 180 g vase</td>
<td>820 g</td>
</tr>
<tr>
<td>After 10 keychains of 8 g</td>
<td>740 g</td>
</tr>
</tbody>
</table>
<p>The <strong>Low Stock (&#x3C; 200g)</strong> warning highlights the spools that need replacing.</p>
<p>Review the list before buying filament, so you do not repeat a color you already have.</p>
<p>When a purchase arrives, change the status from <strong>A Caminho</strong> to <strong>Em Estoque</strong>.</p>
<h2 id="user-content-common-stock-mistakes">Common stock mistakes</h2>
<ul>
<li>Thinking the saved calculation already deducted the filament.</li>
<li>Entering a weight that includes the empty spool.</li>
<li>Not marking a finished spool as <strong>Vazio</strong>.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};