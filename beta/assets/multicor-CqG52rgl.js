var e=`multicor`,t=`en-US`,n={title:`Multicolor Printing`,order:42,group:`workshop`},r=[{depth:1,text:`Multicolor Printing`,slug:`user-content-multicolor-printing`},{depth:2,text:`How to simulate a multicolor print`,slug:`user-content-how-to-simulate-a-multicolor-print`},{depth:2,text:`Example: a 50 g part with 3 colors`,slug:`user-content-example-a-50-g-part-with-3-colors`},{depth:2,text:`How to reduce the waste`,slug:`user-content-how-to-reduce-the-waste`},{depth:2,text:`Common multicolor mistakes`,slug:`user-content-common-multicolor-mistakes`}],i=`<h1 id="user-content-multicolor-printing">Multicolor Printing</h1>
<p>Changing colors wastes filament in the purge and the prime tower. The simulator (AMS, CFS, ACE or MMU) shows what that costs and how much you save by printing several parts together.</p>
<p><img src="wiki/en-US/multicor.webp" alt="multicolor simulator with colors, changes and waste"></p>
<h2 id="user-content-how-to-simulate-a-multicolor-print">How to simulate a multicolor print</h2>
<ol>
<li>In the FDM calculator, enter the weight and cost per kg under <strong>Material</strong>.</li>
<li>Open the <strong>Simulador Multi-Cor (AMS / CFS / ACE / MMU)</strong>.</li>
<li>Enter <strong>Colors</strong>, <strong>Swaps</strong>, <strong>Purge/swap (g)</strong>, <strong>Prime tower (g)</strong> and <strong>Parts on plate</strong>.</li>
<li>Read <strong>Waste on plate</strong>, <strong>Actual weight per part</strong> and the comparison between one part and a full plate.</li>
<li>Select <strong>Apply … g to calculator</strong>.</li>
</ol>
<p>The button fills in the weight per part and the quantity. Check both fields before settling on the price.</p>
<h2 id="user-content-example-a-50-g-part-with-3-colors">Example: a 50 g part with 3 colors</h2>
<p>40 changes of 1.2 g, a 12 g tower, filament at R$ 125 per kg.</p>
<table>
<thead>
<tr>
<th>Parts on the plate</th>
<th>Waste per part</th>
<th>Real weight per part</th>
<th>Filament cost per part</th>
</tr>
</thead>
<tbody>
<tr>
<td>1</td>
<td>60 g</td>
<td>110 g</td>
<td>R$ 13.75</td>
</tr>
<tr>
<td>6</td>
<td>10 g</td>
<td>60 g</td>
<td>R$ 7.50</td>
</tr>
</tbody>
</table>
<p>With 6 parts, each one saves R$ 6.25, or 45.5%.</p>
<h2 id="user-content-how-to-reduce-the-waste">How to reduce the waste</h2>
<p>Print several parts on the same plate, order the colors to change less often and tune the purge in your slicer.</p>
<h2 id="user-content-common-multicolor-mistakes">Common multicolor mistakes</h2>
<ul>
<li>Counting only the part's weight and forgetting the purge.</li>
<li>Entering the changes for one part as if they were for the whole plate without checking in the slicer.</li>
<li>Not reviewing the quantity after applying.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};