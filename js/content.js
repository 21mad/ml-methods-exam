// Dynamic registry of tickets.
// Each ticket module exports default { number, title, topic, source, body, atoms, cheatsheet }.
// New tickets are added to the imports below.

import t01 from "../content/01-stages.js";
import t02 from "../content/02-hypothesis-ttest.js";
import t03 from "../content/03-cross-validation.js";
import t04 from "../content/04-mle.js";
import t05 from "../content/05-gradient-descent.js";
import t06 from "../content/06-regression-ols-gd.js";
import t07 from "../content/07-regression-gd-sgd.js";
import t08 from "../content/08-knn.js";
import t09 from "../content/09-regression-trees.js";
import t10 from "../content/10-ensembles.js";
import t11 from "../content/11-bagging-rf.js";
import t12 from "../content/12-regression-l1-l2.js";
import t13 from "../content/13-logistic-regression.js";
import t14 from "../content/14-multinomial-lr.js";
import t15 from "../content/15-classification-metrics.js";
import t16 from "../content/16-naive-bayes-gaussian.js";
import t17 from "../content/17-svm.js";
import t18 from "../content/18-classification-trees.js";
import t19 from "../content/19-classification-l1-l2.js";
import t20 from "../content/20-nb-bernoulli.js";
import t21 from "../content/21-nb-multinomial.js";
import t22 from "../content/22-mlp.js";
import t23 from "../content/23-kmeans.js";
import t24 from "../content/24-hierarchical-clustering.js";
import t25 from "../content/25-pca.js";
import t26 from "../content/26-cf-user.js";
import t27 from "../content/27-cf-item.js";
import t28 from "../content/28-als.js";
import t29 from "../content/29-distributed-mean-std.js";
import t30 from "../content/30-distributed-cosine.js";
import t31 from "../content/31-distributed-gd.js";
import t32 from "../content/32-distributed-sgd.js";
import t33 from "../content/33-distributed-mf.js";

const allTickets = [
  t01, t02, t03, t04, t05, t06, t07, t08, t09, t10,
  t11, t12, t13, t14, t15, t16, t17, t18, t19, t20,
  t21, t22, t23, t24, t25, t26, t27, t28, t29, t30,
  t31, t32, t33,
];

export const TOPICS = {
  statistics: { label: "Статистика", color: "var(--topic-statistics)", order: 1 },
  regression: { label: "Регрессия", color: "var(--topic-regression)", order: 2 },
  classification: { label: "Классификация", color: "var(--topic-classification)", order: 3 },
  clustering: { label: "Кластеризация", color: "var(--topic-clustering)", order: 4 },
  dimreduce: { label: "Понижение размерности", color: "var(--topic-dimreduce)", order: 5 },
  recsys: { label: "Рекомендательные системы", color: "var(--topic-recsys)", order: 6 },
  distributed: { label: "Распределённые алгоритмы", color: "var(--topic-distributed)", order: 7 },
};

export function getTickets() {
  return allTickets;
}

export function getTicket(num) {
  return allTickets.find((t) => t.number === num) || null;
}

export function groupByTopic() {
  const groups = new Map();
  for (const t of allTickets) {
    if (!groups.has(t.topic)) groups.set(t.topic, []);
    groups.get(t.topic).push(t);
  }
  return [...groups.entries()]
    .map(([topic, items]) => ({ topic, info: TOPICS[topic] || { label: topic, order: 99 }, items }))
    .sort((a, b) => (a.info.order || 99) - (b.info.order || 99));
}
