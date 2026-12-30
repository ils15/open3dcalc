var e=`failure`,t=`en-US`,n={title:`Risk & Failures`,order:14,group:`calculator`},r=[{depth:1,text:`Risk & Failures`,slug:`user-content-risk--failures`},{depth:2,text:`How to set the failure cost`,slug:`user-content-how-to-set-the-failure-cost`},{depth:2,text:`Failure reserve example`,slug:`user-content-failure-reserve-example`},{depth:2,text:`How to choose the rate`,slug:`user-content-how-to-choose-the-rate`},{depth:2,text:`When to review the rate`,slug:`user-content-when-to-review-the-rate`},{depth:2,text:`Common failure rate mistakes`,slug:`user-content-common-failure-rate-mistakes`}],i=`<h1 id="user-content-risk--failures">Risk &#x26; Failures</h1>
<p>Not every print works out. This section sets aside part of the cost for lost parts. It appears at the <strong>Detailed</strong> and <strong>Complete</strong> levels.</p>
<h2 id="user-content-how-to-set-the-failure-cost">How to set the failure cost</h2>
<ol>
<li>Turn on <strong>Enable failure cost</strong>.</li>
<li>In <strong>Failure mode</strong>, choose <strong>Percentage</strong> or <strong>Fixed</strong>.</li>
<li>Enter the <strong>Failure value</strong>.</li>
<li>In percentage mode, use the <strong>Risk multiplier</strong> for harder parts.</li>
</ol>
<p>In percentage mode, failure is calculated on material, energy, machine, wear and labor. Packaging is left out.</p>
<h2 id="user-content-failure-reserve-example">Failure reserve example</h2>
<table>
<thead>
<tr>
<th>Part</th>
<th>Rate</th>
<th>Amount set aside</th>
</tr>
</thead>
<tbody>
<tr>
<td>50 g part</td>
<td>10%</td>
<td>R$ 0.99</td>
</tr>
<tr>
<td>180 g vase</td>
<td>10%</td>
<td>R$ 2.50</td>
</tr>
<tr>
<td>PETG technical part</td>
<td>15%</td>
<td>R$ 5.82</td>
</tr>
</tbody>
</table>
<h2 id="user-content-how-to-choose-the-rate">How to choose the rate</h2>
<p>The reserve is not profit. It pays for the filament, energy and time of the parts you have to redo. Note for a month how many prints failed. If it was 3 out of 30, use 10%. Tall or thin parts, or parts with many supports, call for a higher rate.</p>
<h2 id="user-content-when-to-review-the-rate">When to review the rate</h2>
<p>Review it after changing printer, material or slicer. A new filament usually fails more on the first parts. Once everything is dialed in, you can lower the reserve.</p>
<p>Compare the price with and without the reserve to see how much it weighs.</p>
<h2 id="user-content-common-failure-rate-mistakes">Common failure rate mistakes</h2>
<ul>
<li>Leaving it at zero because the last part came out fine.</li>
<li>Using the same rate for a keychain and a 20-hour part.</li>
<li>Turning failure off and then paying for the reprint out of your own pocket.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};