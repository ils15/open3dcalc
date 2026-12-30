var e=`calculadora`,t=`en-US`,n={title:`Calculator`,order:10,group:`calculator`,tourId:`calc-basico`},r=[{depth:1,text:`Calculator`,slug:`user-content-calculator`},{depth:2,text:`How to calculate a part step by step`,slug:`user-content-how-to-calculate-a-part-step-by-step`},{depth:2,text:`The three detail levels`,slug:`user-content-the-three-detail-levels`},{depth:2,text:`The calculator layouts`,slug:`user-content-the-calculator-layouts`},{depth:2,text:`Quick presets`,slug:`user-content-quick-presets`},{depth:2,text:`Compare two scenarios`,slug:`user-content-compare-two-scenarios`},{depth:2,text:`Comparison example: same part with more markup`,slug:`user-content-comparison-example-same-part-with-more-markup`},{depth:2,text:`Calculator shortcuts`,slug:`user-content-calculator-shortcuts`},{depth:2,text:`Calculator sections`,slug:`user-content-calculator-sections`},{depth:2,text:`Common calculator mistakes`,slug:`user-content-common-calculator-mistakes`}],i=`<h1 id="user-content-calculator">Calculator</h1>
<p>The calculator adds up the costs of a part and shows the selling price. You choose how much detail to see and which screen layout to work in.</p>
<p><img src="wiki/en-US/calculadora.webp" alt="calculator with its sections and the results panel"></p>
<h2 id="user-content-how-to-calculate-a-part-step-by-step">How to calculate a part step by step</h2>
<ol>
<li>Choose <strong>FDM Printing</strong> or <strong>Resin Printing</strong>.</li>
<li>Fill in <strong>Product Name</strong>.</li>
<li>Choose the level: <strong>Quick</strong>, <strong>Detailed</strong> or <strong>Complete</strong>.</li>
<li>Fill in the sections in the order they appear.</li>
<li>Read the <strong>Sell Price</strong>, <strong>Production cost</strong>, <strong>Net profit</strong> and <strong>Real margin</strong>.</li>
<li>Save with <strong>Add to history without deducting inventory</strong>.</li>
</ol>
<h2 id="user-content-the-three-detail-levels">The three detail levels</h2>
<table>
<thead>
<tr>
<th>Level</th>
<th>What you see</th>
</tr>
</thead>
<tbody>
<tr>
<td><strong>Quick</strong></td>
<td>Material, parameters, sales and results</td>
</tr>
<tr>
<td><strong>Detailed</strong></td>
<td>The above plus failures</td>
</tr>
<tr>
<td><strong>Complete</strong></td>
<td>All sections</td>
</tr>
</tbody>
</table>
<p>Changing level does not erase what you typed. Costs from hidden sections, such as machine and wear, still count. The <strong>Customize fields</strong> button lets you choose what shows up.</p>
<h2 id="user-content-the-calculator-layouts">The calculator layouts</h2>
<p>Change the layout in <strong>Settings</strong>, under <strong>Calculator Layout</strong>, or through search with Ctrl+K.</p>
<table>
<thead>
<tr>
<th>Layout</th>
<th>Use it when</th>
</tr>
</thead>
<tbody>
<tr>
<td><strong>Classic</strong></td>
<td>You want the full form by sections</td>
</tr>
<tr>
<td><strong>Bento</strong></td>
<td>You want a compact grid of cards</td>
</tr>
<tr>
<td><strong>Guided</strong></td>
<td>You want four steps: <strong>Part &#x26; material</strong>, <strong>Printer &#x26; time</strong>, <strong>Labor &#x26; extras</strong> and <strong>Final result</strong></td>
</tr>
<tr>
<td><strong>Farm Mode</strong></td>
<td>You have batches and several printers. See <a href="#user-content-farm-mode">Farm Mode</a></td>
</tr>
</tbody>
</table>
<p>In <strong>Guided</strong>, use <strong>Next</strong> and <strong>Previous</strong>. The <strong>Use full calculator</strong> button leaves the wizard.</p>
<h2 id="user-content-quick-presets">Quick presets</h2>
<p>In <strong>Settings</strong>, <strong>Quick Presets</strong> fill several fields at once: <strong>Standard PLA</strong>, <strong>Functional PETG</strong>, <strong>Fast Prototype</strong> and <strong>Marketplace Premium</strong>. After applying one, check every value and change anything that differs in your workshop.</p>
<h2 id="user-content-compare-two-scenarios">Compare two scenarios</h2>
<ol>
<li>Set up the current scenario.</li>
<li>Select <strong>Pin Baseline (A/B)</strong>.</li>
<li>Change the material, the time or the markup.</li>
<li>Compare <strong>Cost</strong>, <strong>Sell Price</strong>, <strong>Net Profit</strong> and <strong>Margin</strong> against the baseline.</li>
<li>Use <strong>Update Baseline</strong> to keep the new scenario as the baseline, or <strong>Clear Comparison</strong> to stop.</li>
</ol>
<p>The <strong>Reset</strong> button puts the fields back to default.</p>
<p>On a phone, the comparison is the <strong>Base A/B</strong> button inside the results. To reset, select the circular arrow beside the product name and confirm. The price appears just above the menu; select <strong>View details</strong> to open the results.</p>
<h2 id="user-content-comparison-example-same-part-with-more-markup">Comparison example: same part with more markup</h2>
<p>A 50 g part with a cost of R$ 12.91.</p>
<table>
<thead>
<tr>
<th>Scenario</th>
<th>Markup</th>
<th>Price</th>
<th>Profit</th>
</tr>
</thead>
<tbody>
<tr>
<td>Baseline (A)</td>
<td>50%</td>
<td>R$ 19.37</td>
<td>R$ 6.46</td>
</tr>
<tr>
<td>New (B)</td>
<td>100%</td>
<td>R$ 25.82</td>
<td>R$ 12.91</td>
</tr>
</tbody>
</table>
<p>The cost is the same. Only the markup changed, and the profit doubled.</p>
<h2 id="user-content-calculator-shortcuts">Calculator shortcuts</h2>
<p>Outside text fields: Ctrl+Z undoes, Ctrl+E exports and Ctrl+P prints.</p>
<h2 id="user-content-calculator-sections">Calculator sections</h2>
<p><a href="#user-content-material">Material</a>, <a href="#user-content-print-parameters">Print Parameters</a>, <a href="#user-content-risk--failures">Risk &#x26; Failures</a>, <a href="#user-content-hardware-wear">Hardware Wear</a>, <a href="#user-content-machine-costs">Machine Costs</a>, <a href="#user-content-fixed-costs">Fixed Costs</a>, <a href="#user-content-labor">Labor</a>, <a href="#user-content-operational--software">Operational &#x26; Software</a>, <a href="#user-content-additional-costs-and-sales">Additional Costs and Sales</a> and <a href="#user-content-results">Results</a>.</p>
<h2 id="user-content-common-calculator-mistakes">Common calculator mistakes</h2>
<ul>
<li>Thinking the <strong>Quick</strong> level ignores machine and wear.</li>
<li>Forgetting to turn on <strong>Add labor to the price</strong>. See <a href="#user-content-labor">Labor</a>.</li>
<li>Not saving to history before moving to another part.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};