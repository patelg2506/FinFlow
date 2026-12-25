import { Chart as ChartJS,CategoryScale,LinearScale,BarElement,LineElement,PointElement,ArcElement,Tooltip,Legend } from "chart.js";
import { Bar,Line,Doughnut } from "react-chartjs-2";
import { adminMoney,count } from "./reportCore";
ChartJS.register(CategoryScale,LinearScale,BarElement,LineElement,PointElement,ArcElement,Tooltip,Legend);
export function formatPeriod(period,groupBy) {
  return new Date(period+"T00:00:00Z").toLocaleDateString("en-IN",groupBy==="month"?
    {month:"short",year:"2-digit",timeZone:"UTC"}:{day:"numeric",month:"short",timeZone:"UTC"});
}
const compact = new Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1});
const options=money=>({responsive:true,maintainAspectRatio:false,animation:false,
  interaction:{mode:"index",intersect:false},
  plugins:{legend:{position:"bottom",labels:{usePointStyle:true,padding:16,color:"#52647a"}},tooltip:{callbacks:{label:c=>c.dataset.label+": "+(money?adminMoney(Math.round(c.parsed.y*100)):count(c.parsed.y))}}},
  scales:{x:{grid:{display:false},ticks:{autoSkip:true,maxTicksLimit:9,maxRotation:0}},
    y:{beginAtZero:true,ticks:{maxTicksLimit:6,precision:money?undefined:0,callback:v=>(money?"₹":"")+compact.format(v)},grid:{color:"#edf2f7"}}}});
export function LedgerChart({series,groupBy}) {
  return <div className="ffr-chart"><Bar role="img" aria-label="Credits and debits by period" options={options(true)} data={{
    labels:series.map(b=>formatPeriod(b.period,groupBy)),
    datasets:[{label:"Credits",data:series.map(b=>b.creditPaise/100),backgroundColor:"#0f766e",borderRadius:4,maxBarThickness:30},
      {label:"Debits",data:series.map(b=>b.debitPaise/100),backgroundColor:"#d97745",borderRadius:4,maxBarThickness:30}]}}/></div>;
}
export function ActivityChart({series,groupBy}) {
  return <div className="ffr-chart"><Line role="img" aria-label="New user registrations and completed transfers by period" options={options(false)} data={{
    labels:series.map(b=>formatPeriod(b.period,groupBy)),datasets:[
      {label:"New registrations",data:series.map(b=>b.newUsers),borderColor:"#2563eb",backgroundColor:"#2563eb",pointRadius:series.length>45?0:3,tension:0},
      {label:"Completed transfers",data:series.map(b=>b.transferCount),borderColor:"#0f766e",backgroundColor:"#0f766e",pointRadius:series.length>45?0:3,tension:0}]}}/></div>;
}
export function StatusChart({current}) {
  const values=[current.activeUsers,current.blockedUsers,current.otherStatusUsers];
  if(!current.totalUsers)return <div className="ffr-empty">No registered users.</div>;
  return <><div className="ffr-donut"><Doughnut role="img" aria-label="Current user account status" data={{
    labels:["Active","Blocked","Other"],datasets:[{data:values,backgroundColor:["#0f766e","#e59d67","#94a3b8"],borderWidth:2,borderColor:"#fff"}]}}
    options={{responsive:true,maintainAspectRatio:false,animation:false,cutout:"70%",plugins:{legend:{display:false}}}}/>
    <div className="ffr-donut-center"><strong>{count(current.totalUsers)}</strong><small>Users</small></div></div>
    <ul className="ffr-status-list">{["Active","Blocked","Other"].map((label,i)=> <li key={label}><span className="ffr-dot" style={{background:["#0f766e","#e59d67","#94a3b8"][i]}}/>{label}<strong>{count(values[i])}</strong></li>)}</ul></>;
}
