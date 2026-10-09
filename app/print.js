/* ============ Invoice / Challan print templates (Tally-style GST invoice) ============ */

function inr(n){ return Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}); }
/* Title-case a unit-of-measure for display, e.g. CUM/cum -> Cum, job -> Job */
function tcase(s){ return String(s||'').toLowerCase().replace(/\b\w/g,m=>m.toUpperCase()); }

/* ---- Number to Indian words with paisa ---- */
function numToWords(num){
  num = Math.round(Number(num)*100)/100;
  if(isNaN(num)) num = 0;
  const neg = num < 0;                 // guard negatives (e.g. advance > salary) so the
  num = Math.abs(num);                 // recursion below never gets a negative and breaks
  const rupees = Math.floor(num);
  const paise = Math.round((num-rupees)*100);
  const a=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const b=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  function two(n){ return n<20?a[n]:b[Math.floor(n/10)]+(n%10?' '+a[n%10]:''); }
  function three(n){ return (n>=100?a[Math.floor(n/100)]+' Hundred'+(n%100?' ':''):'')+(n%100?two(n%100):''); }
  function inWords(n){
    if(n===0) return 'Zero';
    let str='';
    const crore=Math.floor(n/10000000); n%=10000000;
    const lakh=Math.floor(n/100000); n%=100000;
    const thousand=Math.floor(n/1000); n%=1000;
    const hundred=n;
    if(crore) str+=inWords(crore)+' Crore ';
    if(lakh) str+=two(lakh)+' Lakh ';
    if(thousand) str+=two(thousand)+' Thousand ';
    if(hundred) str+=three(hundred);
    return str.trim();
  }
  let words=(neg?'INR Minus ':'INR ')+inWords(rupees)+' Rupees';
  if(paise>0) words+=' and '+two(paise)+' Paisa';
  return words+' Only';
}

/* ---- Compute GST for an invoice ----
   No GSTIN on buyer  => Domestic / Unregistered => NO GST applicable (Bill of Supply)
   Same state as seller => CGST + SGST ;  Other state => IGST */
function computeInvoice(inv, company){
  const taxable = round2(inv.qty * inv.rate);
  const noGst = !(inv.buyerGstin && String(inv.buyerGstin).trim());
  const interState = (inv.buyerStateCode||'') !== company.stateCode;
  const gstRate = noGst ? 0 : (inv.gstRate!=null ? inv.gstRate : 18);
  // Pump charges — optional; GST applies only when the "Apply GST on pump" flag is on
  // AND the buyer is GST-registered. Otherwise pump is added without tax.
  const pump = round2(+inv.pump||0);
  const pumpGst = !!inv.pumpGst && !noGst;
  const pumpTaxable = pumpGst ? pump : 0;
  const baseTaxable = round2(taxable + pumpTaxable);   // value that attracts GST
  let cgst=0,sgst=0,igst=0;
  if(!noGst){
    if(interState){ igst = round2(baseTaxable*gstRate/100); }
    else { cgst = round2(baseTaxable*(gstRate/2)/100); sgst = round2(baseTaxable*(gstRate/2)/100); }
  }
  const totalTax = round2(cgst+sgst+igst);
  const grand = round2(taxable + pump + totalTax);
  return {taxable,interState,gstRate,cgst,sgst,igst,totalTax,grand,noGst,pump,pumpGst,pumpTaxable,baseTaxable};
}
function round2(n){ return Math.round(Number(n)*100)/100; }

/* ---- Full tax invoice HTML ---- */
function invoiceHTML(inv, company, opts){
  const c = computeInvoice(inv, company);
  const isChallan = opts && opts.challan;
  const taxSummary = c.interState
    ? `<tr><td class="c">${esc(inv.hsn)}</td><td class="r">${inr(c.baseTaxable)}</td><td class="c">${c.gstRate}%</td><td class="r">${inr(c.igst)}</td><td class="r">${inr(c.totalTax)}</td></tr>`
    : `<tr><td class="c">${esc(inv.hsn)}</td><td class="r">${inr(c.baseTaxable)}</td><td class="c">${c.gstRate/2}%</td><td class="r">${inr(c.cgst)}</td><td class="c">${c.gstRate/2}%</td><td class="r">${inr(c.sgst)}</td><td class="r">${inr(c.totalTax)}</td></tr>`;
  const taxSummaryHead = c.interState
    ? `<tr><th rowspan="2">HSN/SAC</th><th rowspan="2">Taxable Value</th><th colspan="2">IGST</th><th rowspan="2">Total Tax Amount</th></tr><tr><th>Rate</th><th>Amount</th></tr>`
    : `<tr><th rowspan="2">HSN/SAC</th><th rowspan="2">Taxable Value</th><th colspan="2">CGST</th><th colspan="2">SGST</th><th rowspan="2">Total Tax Amount</th></tr><tr><th>Rate</th><th>Amount</th><th>Rate</th><th>Amount</th></tr>`;

  const docTitle = isChallan ? 'Delivery Challan' : (c.noGst ? 'Invoice (Bill of Supply)' : 'Tax Invoice');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${docTitle} ${esc(inv.no)}</title>
  <style>
    /* margin:0 removes the browser-added date/URL/page-number header & footer.
       Page breathing room comes from body padding instead. */
    @page{size:A4;margin:0}
    *{box-sizing:border-box}
    html,body{margin:0}
    /* A4 with a comfortable buffer so the whole invoice always fits on one page. */
    body{font-family:"Segoe UI",Arial,sans-serif;color:#111;font-size:12px;padding:20mm 9mm 9mm}
    /* Page rhythm requested by the client: a 20mm empty margin at the top (body
       padding-top), a slim blank gap above the bank block (.fill ~12-16mm) and a
       clear band below the frame. min-height is held 60mm under the full page so
       the declaration & footer stay well clear of the non-printable edge. */
    .doc{border:1px solid #000;display:flex;flex-direction:column;min-height:calc(297mm - 60mm)}
    .fill{flex:1 1 auto}
    .title{text-align:center;font-weight:700;padding:5px;font-size:13px;position:relative}
    .title .copy{position:absolute;right:6px;top:5px;font-size:9px;font-weight:400;color:#555}
    table{border-collapse:collapse;width:100%}
    td,th{border:1px solid #000;padding:4px 6px;vertical-align:top}
    .noborder td{border:none}
    /* Fixed column model so the header centre divider lines up exactly with the
       items table's Description|HSN divider (both sit at 100% - 380px). */
    .head,.items{table-layout:fixed}
    /* One even 1px frame: the .doc border is the sole outer edge, so strip the
       inner tables' outer perimeter (left/right) to avoid a doubled 2px line.
       The header's centre divider and all internal grid lines are preserved. */
    .doc>table>tbody>tr>td:last-child,.doc>table>tbody>tr>th:last-child{border-right:0}
    .doc>table:not(.head)>tbody>tr>td:first-child,.doc>table:not(.head)>tbody>tr>th:first-child{border-left:0}
    .head>tbody>tr:first-child>td:first-child,.head>tbody>tr:last-child>td:first-child{border-left:0}
    /* Header -> items junction: keep exactly ONE 1px rule there. The line is owned
       by the items header row's own top border (which always paints), and the head
       table's bottom border is stripped instead. Same 1px total as before, so the
       layout height is unchanged - but the rule above "Description of Goods" can
       never go missing the way a trailing table-bottom border can. */
    .head>tbody>tr:last-child>td{border-bottom:0}
    .r{text-align:right}.c{text-align:center}.b{font-weight:700}
    .head td{vertical-align:top}
    .seller b{font-size:12px}
    .small{font-size:10px}
    .items th{background:#f2f2f2;text-align:center;font-size:10px;vertical-align:middle}
    .items td{vertical-align:middle}
    /* GST charge lines shown as their own rows, entirely bold */
    .items .gst-line td{font-weight:700}
    .items .desc{vertical-align:top}
    .items td{padding-top:8px;padding-bottom:8px}
    .words{padding:5px 6px;font-weight:700}
    .bank td{border:none;padding:3px 5px}
    /* Airier bank block: space under the heading, plus two blank rows (44px)
       under the IFSC row so the declaration line sits a little lower. */
    td.bank{padding-top:8px;padding-bottom:52px}
    /* Keep each bank-detail label on a single line (e.g. "Bank Name") so every
       label:value pair stays on one row with the colons aligned. */
    .bank td:first-child{white-space:nowrap}
    .sign{height:60px}
    .seller{padding:10px 12px}
    .seller-head{display:flex;gap:14px;align-items:center}
    .seller-info{min-width:0}
    .logo{width:80px;height:80px;object-fit:contain;flex:none;display:block}
    .qr{width:64px;height:64px}
    .foot{text-align:center;font-style:italic;padding:5px;font-size:10px}
    @media print{.noprint{display:none}}
  </style></head><body>
  <div class="doc">
    <div class="title">${isChallan?'DELIVERY CHALLAN':(c.noGst?'INVOICE / BILL OF SUPPLY':'TAX INVOICE')}<span class="copy">${isChallan?'':'(ORIGINAL FOR RECIPIENT)'}</span></div>
    <table class="head">
      <tr>
        <td rowspan="4" class="seller">
          <div class="seller-head">
            <img src="${window.LOGO_DATA||''}" class="logo">
            <div class="seller-info">
              <b>M/S ${esc(company.name)}</b><br>
              ${company.addressLines.map(l=>`<span class="small">${esc(l)}</span>`).join('<br>')}<br>
              <span class="small">GSTIN/UIN: <b>${esc(company.gstin)}</b></span><br>
              <span class="small">State Name: ${esc(company.stateName)}, Code: ${esc(company.stateCode)}</span><br>
              <span class="small">E-Mail: ${esc(company.email)}</span>
            </div>
          </div>
        </td>
        <td style="width:190px">Invoice No.<br><b>${esc(inv.no)}</b></td>
        <td style="width:190px">Dated<br><b>${fmtDate(inv.date)}</b></td>
      </tr>
      <tr><td>Delivery Note<br>${esc(inv.no)}</td><td>Mode/Terms of Payment<br>${esc(inv.terms)||'Immediate'}</td></tr>
      <tr><td>Dispatched through<br><b>${esc(inv.dispatchThrough)||'Transit Mixer'}</b></td><td>Motor Vehicle No.<br><b>${esc(inv.vehicle)}</b></td></tr>
      <tr><td>Driver<br>${esc(inv.driver)||'-'}</td><td>Delivery Note Date<br>${fmtDate(inv.date)}</td></tr>
      <tr>
        <td class="seller">
          <b>Buyer (Bill to):</b><br>
          <b>${esc(inv.buyerName)}</b><br>
          <span class="small">${esc(inv.buyerAddress||'').replace(/\n/g,'<br>')}</span><br>
          <span class="small">GSTIN/UIN: <b>${esc(inv.buyerGstin)||'-'}</b></span><br>
          <span class="small">State Name: ${esc(inv.buyerState)}, Code: ${esc(inv.buyerStateCode)}</span>
        </td>
        <td colspan="2" class="seller">
          <b>Site / Project:</b><br>
          <span class="small">${esc(inv.siteName)||'-'}</span><br>
          <span class="small">${esc(inv.siteAddress||'').replace(/\n/g,'<br>')}</span>
        </td>
      </tr>
    </table>
    <table class="items">
      <tr><th style="width:26px">Sl</th><th>Description of Goods</th><th style="width:70px">HSN/SAC</th><th style="width:50px">GST Rate</th><th style="width:70px">Quantity</th><th style="width:70px">Rate</th><th style="width:40px">per</th><th style="width:80px">Amount</th></tr>
      <tr>
        <td class="c">1</td>
        <td class="desc"><b>Ready Mix Concrete Grade (GST) ${esc(inv.gradeName)}</b></td>
        <td class="c">${esc(inv.hsn)}</td>
        <td class="c">${c.noGst?'—':''}</td>
        <td class="r">${inv.qty.toFixed(2)} ${esc(tcase(inv.unit))}</td>
        <td class="r">${inr(inv.rate)}</td>
        <td class="c">${esc(tcase(inv.unit))}</td>
        <td class="r b">${inr(c.taxable)}</td>
      </tr>
      ${c.pump>0?`<tr>
        <td class="c">2</td>
        <td class="desc" style="min-height:0"><b>Concrete Pumping Charges</b>${c.pumpGst?'':' <span class="small">(GST not applicable)</span>'}</td>
        <td class="c">995469</td>
        <td class="c">—</td>
        <td class="r">—</td>
        <td class="r">${inr(c.pump)}</td>
        <td class="c">Job</td>
        <td class="r b">${inr(c.pump)}</td>
      </tr>`:''}
      ${c.noGst?'':(c.interState
        ? `<tr class="gst-line"><td class="c"></td><td>Output IGST</td><td class="c"></td><td class="c">${c.gstRate}%</td><td class="r"></td><td class="r"></td><td class="c"></td><td class="r">${inr(c.igst)}</td></tr>`
        : `<tr class="gst-line"><td class="c"></td><td>Output CGST</td><td class="c"></td><td class="c">${c.gstRate/2}%</td><td class="r"></td><td class="r"></td><td class="c"></td><td class="r">${inr(c.cgst)}</td></tr>
           <tr class="gst-line"><td class="c"></td><td>Output SGST</td><td class="c"></td><td class="c">${c.gstRate/2}%</td><td class="r"></td><td class="r"></td><td class="c"></td><td class="r">${inr(c.sgst)}</td></tr>`)}
      <tr><td colspan="4" class="r b">Total</td><td class="r b">${inv.qty.toFixed(2)} ${esc(tcase(inv.unit))}</td><td colspan="2"></td><td class="r b">₹ ${inr(c.grand)}</td></tr>
    </table>
    <div class="words">Amount Chargeable (in words):&nbsp; ${numToWords(c.grand)} <span style="float:right;font-weight:400">E. &amp; O.E</span></div>
    ${c.noGst
      ? `<div class="words small" style="border-bottom:1px solid #000;padding:6px">GST: <b>NOT APPLICABLE</b> &mdash; Buyer is Domestic / Unregistered (no GSTIN). Issued as a <b>Bill of Supply</b>. No tax charged on this transaction.</div>`
      : `<table>
      ${taxSummaryHead}
      ${taxSummary}
      <tr class="b"><td class="r">Total</td><td class="r">${inr(c.baseTaxable)}</td>${c.interState?`<td></td><td class="r">${inr(c.igst)}</td>`:`<td></td><td class="r">${inr(c.cgst)}</td><td></td><td class="r">${inr(c.sgst)}</td>`}<td class="r">${inr(c.totalTax)}</td></tr>
    </table>
    <div class="words small">Tax Amount (in words): ${numToWords(c.totalTax)}</div>`}
    <div class="fill"></div>
    <table>
      <tr>
        <td style="width:50%" class="bank">
          <b>Company's Bank Details</b>
          <table style="margin-top:20px"><tbody class="bank">
            <tr><td style="width:84px">Bank Name</td><td>: ${esc(company.bank.bank)}</td></tr>
            <tr><td>A/c Holder</td><td>: ${esc(company.bank.name)}</td></tr>
            <tr><td>A/c No.</td><td>: ${esc(company.bank.acno)}</td></tr>
            <tr><td>Branch</td><td>: ${esc(company.bank.branch)}</td></tr>
            <tr><td>IFSC Code</td><td>: ${esc(company.bank.ifsc)}</td></tr>
          </tbody></table>
        </td>
        <td style="width:50%">
          <div class="r" style="padding-top:6px">for <b>M/S ${esc(company.name)}</b></div>
          <div class="sign r" style="padding-top:56px">Authorised Signatory</div>
        </td>
      </tr>
    </table>
    <div style="padding:4px 6px" class="small">
      <b>Declaration:</b> We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
    </div>
    <div class="foot">This is a Computer Generated Invoice.</div>
  </div>
  </body></html>`;
}

/* ---- True vector PDF of the invoice ----
   Draws the same grid as invoiceHTML() with jsPDF, so the download is a real
   PDF with selectable text (not a screenshot of a web page) and stays small
   enough to bundle dozens of them into one ZIP. The HTML template above is
   still what the Print button uses; this mirrors it for file downloads.
   Returns a jsPDF document, or null when the library could not be loaded. */
function invoicePDF(inv, company, opts){
  const JS = window.jspdf && window.jspdf.jsPDF; if(!JS) return null;
  const c = computeInvoice(inv, company);
  const isChallan = !!(opts && opts.challan);
  const d = new JS({unit:'mm', format:'a4', compress:true});

  /* Geometry mirrors the print stylesheet: 9mm side margins, 20mm top margin
     and a frame that is at least 237mm tall, with the column model expressed
     in the same CSS pixels the HTML uses (1px = 25.4/96 mm). */
  const PX=25.4/96, ML=9, MT=20, W=192, FRAME_MIN=237;
  const F13=9.75, F12=9, F10=7.5, F9=6.75;
  const LH12=4.1, LH10=3.4;
  const PADX=6*PX, PADY=4*PX;
  const GREY=242;

  d.setLineWidth(0.2); d.setDrawColor(0); d.setTextColor(17);

  const sz=(pt,style)=>{ d.setFontSize(pt); d.setFont('helvetica',style||'normal'); };
  const tw=(t,pt,style)=>{ sz(pt,style); return d.getTextWidth(String(t)); };
  const wrap=(t,w,pt,style)=>{ sz(pt,style); return d.splitTextToSize(String(t==null?'':t), Math.max(1,w)); };
  const lhOf=l=>l.lh||(l.pt>=F12?LH12:LH10);
  /* Standard-14 Helvetica is WinAnsi, which has no rupee glyph - spell it. */
  const money=n=>'Rs. '+inr(n);
  const lines=(arr)=>arr.filter(x=>x!=null);
  /* Re-flow plain text lines to a column width; rich (segs) lines pass through. */
  const expand=(items,w)=>{ const out=[];
    lines(items).forEach(l=>{ if(l.segs||l.t==null){ out.push(l); return; }
      wrap(l.t, w, l.pt, l.style).forEach(t=>out.push({t:t, pt:l.pt, style:l.style, lh:l.lh})); });
    return out; };

  /* ---- cell helpers: a cell is {x,w,lines,padT,padB,fill,align} ---- */
  function cellH(cell){
    let h=(cell.padT==null?PADY:cell.padT)+(cell.padB==null?PADY:cell.padB);
    cell.lines.forEach(l=>{ h+=lhOf(l); });
    return h+(cell.extra||0);
  }
  function drawCell(cell, top, rowH){
    if(cell.fill!=null){ d.setFillColor(cell.fill); d.rect(cell.x, top, cell.w, rowH, 'F'); }
    let y=top+(cell.padT==null?PADY:cell.padT);
    if(cell.vmid){ y=top+(rowH-(cellH(cell)-(cell.padT==null?PADY:cell.padT)-(cell.padB==null?PADY:cell.padB)))/2; }
    cell.lines.forEach(l=>{
      const lh=lhOf(l); y+=lh; const ty=y-lh*0.26;
      if(l.segs){ let x=cell.x+PADX; l.segs.forEach(s=>{ sz(l.pt,s.style); d.text(String(s.t), x, ty); x+=d.getTextWidth(String(s.t)); }); return; }
      sz(l.pt,l.style);
      const a=l.align||cell.align||'l';
      if(a==='r') d.text(String(l.t), cell.x+cell.w-PADX, ty, {align:'right'});
      else if(a==='c') d.text(String(l.t), cell.x+cell.w/2, ty, {align:'center'});
      else d.text(String(l.t), cell.x+PADX, ty);
    });
  }
  /* A row is a set of cells plus the x positions of its internal dividers. */
  function rowOf(cells, opt){
    const o=opt||{};
    return {cells:cells, divs:o.divs, minH:o.minH||0, noRule:!!o.noRule, img:o.img,
      h:function(){ let m=this.minH; this.cells.forEach(cl=>{ m=Math.max(m,cellH(cl)); }); return m; }};
  }
  function drawRow(r, top){
    const h=r.hCached;
    r.cells.forEach(cl=>drawCell(cl, top, h));
    if(r.img) d.addImage(r.img.data, 'JPEG', r.img.x, top+r.img.dy, r.img.w, r.img.h);
    (r.divs||r.cells.slice(1).map(cl=>cl.x)).forEach(x=>d.line(x, top, x, top+h));
    if(!r.noRule) d.line(ML, top+h, ML+W, top+h);
    return h;
  }

  /* ---- column model (identical to the HTML table-layout:fixed widths) ---- */
  const SL=26*PX, HSN=70*PX, GSTR=50*PX, QTY=70*PX, RATE=70*PX, PER=40*PX, AMT=80*PX;
  const DESC=W-(SL+HSN+GSTR+QTY+RATE+PER+AMT);
  const IX=[ML, ML+SL, ML+SL+DESC, ML+SL+DESC+HSN, ML+SL+DESC+HSN+GSTR,
            ML+SL+DESC+HSN+GSTR+QTY, ML+SL+DESC+HSN+GSTR+QTY+RATE, ML+W-AMT, ML+W];
  const SW=SL+DESC, RW=(W-SW)/2;                 // seller block / two header columns
  const HX=[ML, ML+SW, ML+SW+RW, ML+W];

  const rows=[];
  const addr=s=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean);

  /* 1. title */
  rows.push(rowOf([
    {x:ML, w:W, align:'c', padT:5*PX, padB:5*PX,
     lines:[{t:isChallan?'DELIVERY CHALLAN':(c.noGst?'INVOICE / BILL OF SUPPLY':'TAX INVOICE'), pt:F13, style:'bold'}]},
    ...(isChallan?[]:[{x:ML, w:W-2, align:'r', padT:5*PX, padB:5*PX,
     lines:[{t:'(ORIGINAL FOR RECIPIENT)', pt:F9, style:'normal'}]}])
  ], {divs:[]}));

  /* 2. seller block + four despatch rows */
  const logoH=80*PX, sellerPad=10*PX;
  const infoX0=ML+10*25.4/96+80*25.4/96+3.5;
  const sellerW=ML+SW-(infoX0-PADX)-2;
  const sellerLines=expand([
    {t:'M/S '+company.name, pt:F12, style:'bold'},
    ...company.addressLines.map(l=>({t:l, pt:F10, style:'normal'})),
    {pt:F10, segs:[{t:'GSTIN/UIN: ',style:'normal'},{t:company.gstin,style:'bold'}]},
    {t:'State Name: '+company.stateName+', Code: '+company.stateCode, pt:F10, style:'normal'},
    {t:'E-Mail: '+company.email, pt:F10, style:'normal'}
  ], sellerW-2*PADX);
  const infoX=ML+sellerPad+logoH+3.5;
  const seller={x:infoX-PADX, w:sellerW, padT:sellerPad, padB:sellerPad, lines:sellerLines};
  const pair=(a,b,bold)=>({lines:[{t:a,pt:F12,style:'normal'},{t:b||'-',pt:F12,style:bold?'bold':'normal'}]});
  const hr=[
    [pair('Invoice No.', inv.no, true), pair('Dated', fmtDate(inv.date), true)],
    [pair('Delivery Note', inv.no), pair('Mode/Terms of Payment', inv.terms||'Immediate')],
    [pair('Dispatched through', inv.dispatchThrough||'Transit Mixer', true), pair('Motor Vehicle No.', inv.vehicle, true)],
    [pair('Driver', inv.driver||'-'), pair('Delivery Note Date', fmtDate(inv.date))]
  ];
  const hRowH=Math.max(2*PADY+2*LH12, 0);
  const sellerH=Math.max(cellH(seller), sellerPad*2+logoH, hRowH*4);
  hr.forEach((pr,i)=>{
    const cells=[{x:HX[1], w:RW, lines:pr[0].lines},{x:HX[2], w:RW, lines:pr[1].lines}];
    const r=rowOf(cells, {divs:[HX[1],HX[2]], minH:sellerH/4,
      img:i===0?{data:window.LOGO_DATA, x:ML+sellerPad, dy:sellerPad, w:logoH, h:logoH}:null});
    if(i<3) r.ruleSeg=[HX[1], ML+W];
    if(i===0) r.cells.unshift(seller);
    rows.push(r);
  });

  /* 3. buyer / site */
  const buyer={x:ML, w:SW, padT:sellerPad, padB:sellerPad, lines:expand([
    {t:'Buyer (Bill to):', pt:F12, style:'bold'},
    {t:inv.buyerName, pt:F12, style:'bold'},
    ...addr(inv.buyerAddress).map(l=>({t:l, pt:F10, style:'normal'})),
    {pt:F10, segs:[{t:'GSTIN/UIN: ',style:'normal'},{t:inv.buyerGstin||'-',style:'bold'}]},
    {t:'State Name: '+(inv.buyerState||'')+', Code: '+(inv.buyerStateCode||''), pt:F10, style:'normal'}
  ], SW-2*PADX)};
  const site={x:HX[1], w:RW*2, padT:sellerPad, padB:sellerPad, lines:expand([
    {t:'Site / Project:', pt:F12, style:'bold'},
    {t:inv.siteName||'-', pt:F10, style:'normal'},
    ...addr(inv.siteAddress).map(l=>({t:l, pt:F10, style:'normal'}))
  ], RW*2-2*PADX)};
  rows.push(rowOf([buyer, site], {divs:[HX[1]]}));

  /* 4. items header */
  const HEADS=['Sl','Description of Goods','HSN/SAC','GST Rate','Quantity','Rate','per','Amount'];
  rows.push(rowOf(HEADS.map((t,i)=>({x:IX[i], w:IX[i+1]-IX[i], align:'c', vmid:true, fill:i===0?GREY:GREY,
    lines:wrap(t, IX[i+1]-IX[i]-2*PADX, F10, 'bold').map(s=>({t:s, pt:F10, style:'bold', lh:3.2}))})),
    {divs:IX.slice(1,-1), minH:9}));

  /* 5. item rows */
  const itemPad=8*PX;
  const itemRow=(cols,bold)=>rowOf(cols.map((cl,i)=>({x:IX[i], w:IX[i+1]-IX[i], align:cl.a||'l', vmid:true,
    padT:itemPad, padB:itemPad,
    lines:cl.t===''?[]:wrap(cl.t, IX[i+1]-IX[i]-2*PADX, F12, cl.b||bold?'bold':'normal')
      .map(s=>({t:s, pt:F12, style:cl.b||bold?'bold':'normal'}))})), {divs:IX.slice(1,-1)});
  rows.push(itemRow([{t:'1',a:'c'},{t:'Ready Mix Concrete Grade (GST) '+inv.gradeName,b:1},{t:inv.hsn,a:'c'},
    {t:c.noGst?'-':'',a:'c'},{t:inv.qty.toFixed(2)+' '+tcase(inv.unit),a:'r'},{t:inr(inv.rate),a:'r'},
    {t:tcase(inv.unit),a:'c'},{t:inr(c.taxable),a:'r',b:1}]));
  if(c.pump>0) rows.push(itemRow([{t:'2',a:'c'},
    {t:'Concrete Pumping Charges'+(c.pumpGst?'':' (GST not applicable)'),b:1},{t:'995469',a:'c'},{t:'-',a:'c'},
    {t:'-',a:'r'},{t:inr(c.pump),a:'r'},{t:'Job',a:'c'},{t:inr(c.pump),a:'r',b:1}]));
  if(!c.noGst){
    if(c.interState) rows.push(itemRow([{t:'',a:'c'},{t:'Output IGST'},{t:'',a:'c'},{t:c.gstRate+'%',a:'c'},
      {t:'',a:'r'},{t:'',a:'r'},{t:'',a:'c'},{t:inr(c.igst),a:'r'}], true));
    else {
      rows.push(itemRow([{t:'',a:'c'},{t:'Output CGST'},{t:'',a:'c'},{t:(c.gstRate/2)+'%',a:'c'},
        {t:'',a:'r'},{t:'',a:'r'},{t:'',a:'c'},{t:inr(c.cgst),a:'r'}], true));
      rows.push(itemRow([{t:'',a:'c'},{t:'Output SGST'},{t:'',a:'c'},{t:(c.gstRate/2)+'%',a:'c'},
        {t:'',a:'r'},{t:'',a:'r'},{t:'',a:'c'},{t:inr(c.sgst),a:'r'}], true));
    }
  }
  /* total: "Total" spans Sl..GST Rate, then qty, a blank Rate+per span, amount */
  rows.push(rowOf([
    {x:IX[0], w:IX[4]-IX[0], align:'r', lines:[{t:'Total', pt:F12, style:'bold'}]},
    {x:IX[4], w:IX[5]-IX[4], align:'r', lines:[{t:inv.qty.toFixed(2)+' '+tcase(inv.unit), pt:F12, style:'bold'}]},
    {x:IX[5], w:IX[7]-IX[5], lines:[]},
    {x:IX[7], w:AMT, align:'r', lines:[{t:money(c.grand), pt:F12, style:'bold'}]}
  ], {divs:[IX[4],IX[5],IX[7]]}));

  /* 6. amount in words */
  rows.push(rowOf([
    {x:ML, w:W-28, padT:5*PX, padB:5*PX,
     lines:[{t:'Amount Chargeable (in words):  '+numToWords(c.grand), pt:F12, style:'bold'}]},
    {x:ML, w:W-2, align:'r', padT:5*PX, padB:5*PX, lines:[{t:'E. & O.E', pt:F12, style:'normal'}]}
  ], {divs:[]}));

  /* 7. tax summary */
  if(c.noGst){
    rows.push(rowOf([{x:ML, w:W, padT:6*PX, padB:6*PX, lines:wrap(
      'GST: NOT APPLICABLE - Buyer is Domestic / Unregistered (no GSTIN). Issued as a Bill of Supply. No tax charged on this transaction.',
      W-2*PADX, F10, 'bold').map(s=>({t:s, pt:F10, style:'bold'}))}], {divs:[]}));
  } else {
    const frac = c.interState ? [0.15,0.25,0.10,0.20,0.30] : [0.14,0.20,0.08,0.14,0.08,0.14,0.22];
    const TX=[ML]; frac.forEach(f=>TX.push(TX[TX.length-1]+f*W)); TX[TX.length-1]=ML+W;
    const grp = c.interState ? [{t:'IGST', a:2, b:4}] : [{t:'CGST', a:2, b:4},{t:'SGST', a:4, b:6}];
    const spanCols = c.interState ? [0,1,4] : [0,1,6];
    const hTop=[], hBot=[];
    const labels = c.interState ? ['HSN/SAC','Taxable Value',null,null,'Total Tax Amount']
                                : ['HSN/SAC','Taxable Value',null,null,null,null,'Total Tax Amount'];
    spanCols.forEach(i=>hTop.push({x:TX[i], w:TX[i+1]-TX[i], align:'c', vmid:true,
      lines:[{t:labels[i], pt:F12, style:'bold'}]}));
    grp.forEach(g=>hTop.push({x:TX[g.a], w:TX[g.b]-TX[g.a], align:'c',
      lines:[{t:g.t, pt:F12, style:'bold'}]}));
    const subs = c.interState ? [[2,'Rate'],[3,'Amount']] : [[2,'Rate'],[3,'Amount'],[4,'Rate'],[5,'Amount']];
    subs.forEach(s=>hBot.push({x:TX[s[0]], w:TX[s[0]+1]-TX[s[0]], align:'c', lines:[{t:s[1], pt:F12, style:'bold'}]}));
    const topH=2*PADY+LH12, botH=2*PADY+LH12;
    rows.push(rowOf(hTop, {divs:TX.slice(1,-1).filter((x,i)=>{
      const col=i+1; return spanCols.indexOf(col)>=0 || grp.some(g=>g.a===col||g.b===col); }),
      minH:topH, noRule:true}));
    rows[rows.length-1].ruleSeg=[TX[2], TX[c.interState?4:6]];
    rows.push(rowOf(hBot, {divs:TX.slice(1,-1), minH:botH}));
    const vals = c.interState
      ? [inv.hsn, inr(c.baseTaxable), c.gstRate+'%', inr(c.igst), inr(c.totalTax)]
      : [inv.hsn, inr(c.baseTaxable), (c.gstRate/2)+'%', inr(c.cgst), (c.gstRate/2)+'%', inr(c.sgst), inr(c.totalTax)];
    const al = c.interState ? ['c','r','c','r','r'] : ['c','r','c','r','c','r','r'];
    rows.push(rowOf(vals.map((v,i)=>({x:TX[i], w:TX[i+1]-TX[i], align:al[i], lines:[{t:v, pt:F12, style:'normal'}]})),
      {divs:TX.slice(1,-1)}));
    const tot = c.interState
      ? ['Total', inr(c.baseTaxable), '', inr(c.igst), inr(c.totalTax)]
      : ['Total', inr(c.baseTaxable), '', inr(c.cgst), '', inr(c.sgst), inr(c.totalTax)];
    rows.push(rowOf(tot.map((v,i)=>({x:TX[i], w:TX[i+1]-TX[i], align:i===0?'r':al[i],
      lines:v===''?[]:[{t:v, pt:F12, style:'bold'}]})), {divs:TX.slice(1,-1)}));
    rows.push(rowOf([{x:ML, w:W, padT:5*PX, padB:5*PX,
      lines:[{t:'Tax Amount (in words): '+numToWords(c.totalTax), pt:F10, style:'bold'}]}], {divs:[]}));
  }

  /* ---- measure, then place the bank block at the foot of the frame ---- */
  rows.forEach(r=>{ r.hCached=r.h(); });
  const bankPadT=8*PX, bankPadB=52*PX, bankRowLH=3.9, bankGap=20*PX;
  const bankLabels=[['Bank Name',company.bank.bank],['A/c Holder',company.bank.name],
    ['A/c No.',company.bank.acno],['Branch',company.bank.branch],['IFSC Code',company.bank.ifsc]];
  const bankH=bankPadT+LH12+bankGap+bankLabels.length*bankRowLH+bankPadB;
  const declH=2*4*PX+LH10, footH=2*5*PX+LH10;
  let contentH=0; rows.forEach(r=>{ contentH+=r.hCached; });
  const fill=Math.max(0, FRAME_MIN-(contentH+bankH+declH+footH));
  const frameH=contentH+fill+bankH+declH+footH;

  /* ---- draw ---- */
  let y=MT;
  rows.forEach(r=>{
    const seg=r.ruleSeg; const keep=r.noRule;
    if(seg) r.noRule=true;
    drawRow(r, y);
    if(seg) d.line(seg[0], y+r.hCached, seg[1], y+r.hCached);
    r.noRule=keep;
    y+=r.hCached;
  });
  y+=fill;

  /* bank details + signatory */
  const half=ML+W/2;
  d.line(half, y, half, y+bankH);
  sz(F12,'bold'); d.text("Company's Bank Details", ML+PADX, y+bankPadT+LH12*0.75);
  let by=y+bankPadT+LH12+bankGap;
  bankLabels.forEach(p=>{
    by+=bankRowLH; sz(F12,'normal');
    d.text(p[0], ML+PADX+1.3, by-bankRowLH*0.26);
    d.text(': '+p[1], ML+PADX+1.3+22, by-bankRowLH*0.26);
  });
  sz(F12,'normal'); d.text('for ', ML+W-PADX-tw('M/S '+company.name,F12,'bold'), y+bankPadT+LH12*0.75, {align:'right'});
  sz(F12,'bold');   d.text('M/S '+company.name, ML+W-PADX, y+bankPadT+LH12*0.75, {align:'right'});
  sz(F12,'normal'); d.text('Authorised Signatory', ML+W-PADX, y+bankPadT+LH12+56*PX, {align:'right'});
  y+=bankH; d.line(ML, y, ML+W, y);

  /* declaration + footer */
  sz(F10,'bold');   d.text('Declaration:', ML+PADX, y+4*PX+LH10*0.75);
  const dw=tw('Declaration: ',F10,'bold');
  sz(F10,'normal'); d.text('We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
    ML+PADX+dw, y+4*PX+LH10*0.75);
  y+=declH; d.line(ML, y, ML+W, y);
  sz(F10,'italic'); d.text('This is a Computer Generated Invoice.', ML+W/2, y+5*PX+LH10*0.75, {align:'center'});
  y+=footH;

  /* outer frame last, so it sits cleanly over every row rule */
  d.rect(ML, MT, W, frameH);
  return d;
}

function taxTable(c,inv){
  if(c.noGst) return `<span class="small b">GST: Not Applicable</span> <span class="small">(Domestic / Unregistered buyer)</span>`;
  if(c.interState) return `<span class="small b">Output IGST-${c.gstRate}%</span> &nbsp;&nbsp;<span class="small">${c.gstRate}% &nbsp; ₹ ${inr(c.igst)}</span>`;
  return `<span class="small b">Output CGST-${c.gstRate/2}%</span> ${c.gstRate/2}% ₹${inr(c.cgst)}<br><span class="small b">Output SGST-${c.gstRate/2}%</span> ${c.gstRate/2}% ₹${inr(c.sgst)}`;
}

function fmtDate(d){
  if(!d) return '';
  const dt = new Date(d+'T00:00:00');
  const m=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${String(dt.getDate()).padStart(2,'0')}-${m[dt.getMonth()]}-${dt.getFullYear()}`;
}

/* In-page overlay preview + print (robust when pop-ups blocked or hosted in a sandbox) */
function openPrint(html, onPdf){
  const old = document.getElementById('printOverlay'); if(old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'printOverlay';
  ov.innerHTML = `
    <div class="po-bar">
      <b>Invoice preview</b>
      <button class="po-print">🖨 Print</button>
      <button class="po-close">✕ Close</button>
    </div>
    <iframe class="po-frame" title="Invoice"></iframe>`;
  document.body.appendChild(ov);
  const frame = ov.querySelector('.po-frame');
  frame.srcdoc = html;
  const printBtn = ov.querySelector('.po-print');
  if(onPdf){
    const b=document.createElement('button'); b.className='po-print'; b.textContent='⬇ Download PDF';
    b.onclick = ()=>{ try{ onPdf(); }catch(e){} };
    ov.querySelector('.po-bar').insertBefore(b, printBtn);
  }
  printBtn.onclick = ()=>{
    try{ frame.contentWindow.focus(); frame.contentWindow.print(); }
    catch(e){ window.print(); }
  };
  ov.querySelector('.po-close').onclick = ()=> ov.remove();
  ov.addEventListener('click', e=>{ if(e.target===ov) ov.remove(); });
}

/* ---- Batching Slip — mix design for the selected grade, scaled to the dispatch quantity ---- */
function batchSlipHTML(inv, company, mix){
  const co=company; const qty=Number(inv.qty)||0;
  const M=mix||{cement:0,sand:0,agg20:0,agg12:0,water:0,admix:0};
  const rows=[
    ['Cement (OPC 53)', M.cement, 'kg', (M.cement*qty/50)],
    ['River / M-Sand', M.sand, 'kg', null],
    ['Coarse Aggregate 20mm', M.agg20, 'kg', null],
    ['Coarse Aggregate 12mm', M.agg12, 'kg', null],
    ['Water', M.water, 'ltr', null],
    ['Admixture', M.admix, 'ltr', null],
  ];
  const body=rows.map(r=>{
    const per=Number(r[1])||0, tot=per*qty;
    const extra = r[3]!=null ? ` <span class="muted">(${(Number(r[3])||0).toFixed(1)} bags)</span>` : '';
    return `<tr><td>${r[0]}</td><td class="r">${per.toFixed(2)} ${r[2]}/Cum</td><td class="r"><b>${tot.toFixed(2)} ${r[2]}</b>${extra}</td></tr>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Batching Slip — ${esc(inv.no)}</title>
    <style>@page{size:A4;margin:0}body{font-family:"Segoe UI",Arial,sans-serif;color:#111;font-size:12px;padding:12mm;margin:0}
    h2{margin:0}.muted{color:#666}table{border-collapse:collapse;width:100%;margin-top:10px}
    td,th{border:1px solid #999;padding:5px 7px}.r{text-align:right}th{background:#f0f0f0;text-align:left}
    .head{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #14508c;padding-bottom:8px}
    .meta{display:flex;flex-wrap:wrap;gap:6px 26px;margin-top:10px}.meta div{font-size:12px}
    .big{background:#14508c;color:#fff;padding:8px 12px;border-radius:6px;display:inline-block;margin-top:10px;font-size:15px;font-weight:700}
    .sign{margin-top:34px;display:flex;justify-content:space-between}</style></head><body>
    <div class="head"><div><h2>${esc(co.name)}</h2><div class="muted">${esc(co.addressLines.join(', '))}<br>GSTIN: ${esc(co.gstin)}</div></div>
      <img src="${window.LOGO_DATA}" style="width:70px;height:70px;object-fit:contain"></div>
    <h3 style="margin:12px 0 0">BATCHING SLIP</h3>
    <div class="meta">
      <div><b>Slip / Ref No:</b> ${esc(inv.no)||'-'}</div>
      <div><b>Date:</b> ${fmtDate(inv.date)}</div>
      <div><b>Customer:</b> ${esc(inv.buyerName)||'-'}</div>
      <div><b>Site:</b> ${esc(inv.siteName)||'-'}</div>
      <div><b>Vehicle:</b> ${esc(inv.vehicle)||'-'}</div>
      <div><b>Dispatched Through:</b> ${esc(inv.dispatchThrough)||'-'}</div>
    </div>
    <div class="big">Grade ${esc(inv.gradeName)||'-'} &nbsp;•&nbsp; ${qty.toFixed(2)} ${esc(inv.unit)||'Cum'}</div>
    <table><thead><tr><th>Material</th><th class="r">Design (per Cum)</th><th class="r">Required for ${qty.toFixed(2)} Cum</th></tr></thead>
    <tbody>${body}</tbody></table>
    <div class="muted" style="margin-top:8px">Indicative mix design — adjust for moisture, workability &amp; site conditions before batching.</div>
    <div class="sign"><div>Batched by: ____________________</div><div>Approved by: ____________________</div></div>
    <div class="muted" style="margin-top:18px;text-align:center">This is a computer-generated batching slip.</div>
    </body></html>`;
}
