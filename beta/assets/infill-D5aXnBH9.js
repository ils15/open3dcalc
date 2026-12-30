var e=`infill`,t=`en-US`,n={title:`Infill Calculator`,order:43,group:`workshop`},r=[{depth:1,text:`Infill Calculator`,slug:`user-content-infill-calculator`},{depth:2,text:`How to compare infill levels`,slug:`user-content-how-to-compare-infill-levels`},{depth:2,text:`Example: a 50 × 50 × 30 mm block`,slug:`user-content-example-a-50--50--30-mm-block`},{depth:2,text:`How to choose the percentage`,slug:`user-content-how-to-choose-the-percentage`},{depth:2,text:`Common infill mistakes`,slug:`user-content-common-infill-mistakes`}],i=`<h1 id="user-content-infill-calculator">Infill Calculator</h1>
<p>Infill changes the weight and cost of a part. Here you compare several percentages before slicing.</p>
<p><img src="wiki/en-US/infill.webp" alt="infill calculator with dimensions and comparison"></p>
<h2 id="user-content-how-to-compare-infill-levels">How to compare infill levels</h2>
<ol>
<li>Open the <strong>Infill Calculator</strong>.</li>
<li>Enter the part's <strong>Width</strong>, <strong>Depth</strong> and <strong>Height</strong>.</li>
<li>Enter <strong>Wall Thickness</strong>, <strong>Top/Bottom Layers</strong> and <strong>Layer Height</strong>.</li>
<li>Choose the <strong>Material</strong> and the <strong>Infill %</strong>.</li>
<li>Check <strong>Estimated Weight</strong>, <strong>Material Cost</strong> and the <strong>Infill Comparison</strong>.</li>
<li>Select <strong>Apply …% to Calculator</strong> to carry over the percentage.</li>
</ol>
<h2 id="user-content-example-a-50--50--30-mm-block">Example: a 50 × 50 × 30 mm block</h2>
<p>1.2 mm walls, 4 top and bottom layers, 0.2 mm layer height, PLA at R$ 125 per kg.</p>
<table>
<thead>
<tr>
<th>Infill</th>
<th>Weight</th>
<th>Cost</th>
</tr>
</thead>
<tbody>
<tr>
<td>10%</td>
<td>21.8 g</td>
<td>R$ 2.72</td>
</tr>
<tr>
<td>20%</td>
<td>29.7 g</td>
<td>R$ 3.71</td>
</tr>
<tr>
<td>30%</td>
<td>37.6 g</td>
<td>R$ 4.70</td>
</tr>
<tr>
<td>50%</td>
<td>53.4 g</td>
<td>R$ 6.68</td>
</tr>
<tr>
<td>100%</td>
<td>93.0 g</td>
<td>R$ 11.63</td>
</tr>
</tbody>
</table>
<p>At 15%, the weight is 25.8 g.</p>
<h2 id="user-content-how-to-choose-the-percentage">How to choose the percentage</h2>
<p>Decorative parts are fine with little infill. Parts that take load need more walls and infill. Test one part before producing in quantity.</p>
<p>To check the savings, compare two rows of the table. Going from 20% to 10% on the example block removes 7.9 g and R$ 0.99 from the cost of each part.</p>
<p>After applying the percentage, go back to the calculator and check the weight and price.</p>
<h2 id="user-content-common-infill-mistakes">Common infill mistakes</h2>
<ul>
<li>Using 100% when you do not need to.</li>
<li>Forgetting that walls and top layers also weigh something.</li>
<li>Treating the estimate as the exact slicer weight.</li>
</ul>
<p>See also <a href="#user-content-3d-model-and-g-code">3D Model and G-code</a>.</p>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};