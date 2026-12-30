var e=`hardware`,t=`en-US`,n={title:`Hardware Wear`,order:15,group:`calculator`},r=[{depth:1,text:`Hardware Wear`,slug:`user-content-hardware-wear`},{depth:2,text:`How to fill in FDM wear`,slug:`user-content-how-to-fill-in-fdm-wear`},{depth:2,text:`How to fill in resin wear`,slug:`user-content-how-to-fill-in-resin-wear`},{depth:2,text:`Wear example`,slug:`user-content-wear-example`},{depth:2,text:`How to add sandpaper, paint and glue`,slug:`user-content-how-to-add-sandpaper-paint-and-glue`},{depth:2,text:`Common wear mistakes`,slug:`user-content-common-wear-mistakes`}],i=`<h1 id="user-content-hardware-wear">Hardware Wear</h1>
<p>The nozzle, bed, LCD screen and FEP film wear out with use. This section charges each part its share. It appears at the <strong>Complete</strong> level.</p>
<h2 id="user-content-how-to-fill-in-fdm-wear">How to fill in FDM wear</h2>
<ol>
<li>Turn on <strong>Nozzle</strong>.</li>
<li>Enter <strong>Nozzle Cost</strong> and <strong>Service Life</strong> in kilos.</li>
<li>Turn on <strong>Bed &#x26; Adhesion</strong> and enter <strong>Adhesive Cost/Print</strong>.</li>
</ol>
<h2 id="user-content-how-to-fill-in-resin-wear">How to fill in resin wear</h2>
<ol>
<li>Under <strong>Hardware (Resin)</strong>, enter <strong>LCD Screen Cost</strong> and <strong>LCD Lifespan</strong> in hours.</li>
<li>Enter <strong>FEP Film Cost</strong> and <strong>FEP Durability</strong> in prints.</li>
<li>Under <strong>Washing &#x26; Curing</strong>, choose the washing liquid, the cost of the alcohol and the volume used.</li>
<li>Enter the time and power of the UV cure.</li>
</ol>
<h2 id="user-content-wear-example">Wear example</h2>
<table>
<thead>
<tr>
<th>Item</th>
<th>Math</th>
<th>Value</th>
</tr>
</thead>
<tbody>
<tr>
<td>Nozzle and bed, 50 g part</td>
<td>R$ 25 every 5 kg plus R$ 0.20</td>
<td>R$ 0.45</td>
</tr>
<tr>
<td>Nozzle and bed, 180 g vase</td>
<td>same basis</td>
<td>R$ 1.10</td>
</tr>
<tr>
<td>Screen and FEP, 4 h resin print</td>
<td>R$ 400 over 2,000 h and R$ 80 over 50 prints</td>
<td>R$ 2.40</td>
</tr>
<tr>
<td>Washing and curing</td>
<td>alcohol and UV light</td>
<td>R$ 2.51</td>
</tr>
</tbody>
</table>
<h2 id="user-content-how-to-add-sandpaper-paint-and-glue">How to add sandpaper, paint and glue</h2>
<p>In FDM, turn on <strong>Add finishing supplies to the price</strong> and enter the amount in <strong>Finishing Supplies</strong>. The switch starts off. While it is off, the field is locked and you see the note "Off: this cost is not in the price."</p>
<h2 id="user-content-common-wear-mistakes">Common wear mistakes</h2>
<ul>
<li>Setting wear to zero because the nozzle is still good.</li>
<li>Using a brass nozzle's service life for fiber-filled filaments, which wear it out much faster.</li>
<li>Forgetting FEP replacement on resin.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};