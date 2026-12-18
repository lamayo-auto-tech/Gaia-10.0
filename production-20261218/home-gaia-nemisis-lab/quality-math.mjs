export function conversionForecast({leads,responseRate,purchaseRate,unitCents}) {
 if (![leads,unitCents].every(x=>Number.isSafeInteger(x)&&x>=0) || ![responseRate,purchaseRate].every(x=>Number.isFinite(x)&&x>=0&&x<=1)) throw new RangeError('Invalid forecast inputs');
 const respondents=leads*responseRate;
 const sales=respondents*purchaseRate;
 const expectedRevenueCents=Math.round(sales*unitCents);
 if (!Number.isSafeInteger(expectedRevenueCents)) throw new RangeError('Forecast exceeds safe integer range');
 return {respondents,sales,expectedRevenueCents};
}
