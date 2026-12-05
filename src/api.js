export const post = async d => {
  const r = await fetch(window.CONFIG.API_URL, { method: 'POST', body: JSON.stringify(d) });
  return r.json();
};
export const money = n => '₹' + Number(n).toLocaleString('en-IN');
