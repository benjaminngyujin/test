import { INewsItem, IViewEvent, InteractionType } from '../src/webparts/innovationPulse/models/NewsModels';

// Fictional records only. Kept outside src so the portable production handoff stays clean.
const topics = [
  ['Asset & Wealth', 'Digital investment tools simplify portfolio discovery'],
  ['Blockchain, Web3 & DeFi', 'Tokenised assets enter a new interoperability pilot'],
  ['Customer & User Experience', 'Accessible onboarding reduces customer friction'],
  ['Emerging Innovations, Buzz & Trends', 'New computing interfaces reshape workplace tools'],
  ['GenAI', 'AI assistants support relationship managers'],
  ['Lending', 'Small businesses explore faster credit assessment'],
  ['Metaverse & Mixed Reality', 'Immersive training supports branch teams'],
  ['Payments', 'Cross-border payment networks connect new markets'],
  ['Quantum Computing', 'Banks investigate quantum-safe communications']
];

// Explicitly assigned image records for selected fictional articles. Not used as fallback hero artwork.
const articlePhotos: { [id: number]: string } = {
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- webpack asset URL
  1: require('./assets/news/digital-investment.jpg'),
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- webpack asset URL
  7: require('./assets/news/tokenisation.jpg'),
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- webpack asset URL
  25: require('./assets/news/ai-assistants.jpg'),
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- webpack asset URL
  43: require('./assets/news/cross-border.jpg')
};

export function createArticles(): INewsItem[] {
  return topics.reduce<INewsItem[]>((items, [Category, headline], categoryIndex) => {
    for (let variant = 0; variant < 6; variant++) {
      const Id = categoryIndex * 6 + variant + 1;
      items.push({
        Id, Title: `${headline}${variant ? ` — pilot ${variant + 1}` : ''}`,
        articlebody: `FICTIONAL UI TEST ARTICLE. This sample explores ${Category.toLowerCase()} in financial services.\n\nA demonstration team is evaluating customer needs, operational constraints and possible adoption paths. No real company announcement or research finding is represented.\n\nThe pilot includes discovery, a limited trial and a review of customer feedback. This longer paragraph helps test card truncation, reader scrolling and responsive layouts.`,
        sourceurl: `/sample-source.html?article=${Id}`, articledate: new Date(Date.now() - Math.floor(variant / 2) * 86400000).toISOString(),
        Order: 100 - Id, Category, SubCategory: variant % 2 ? 'Market developments' : 'Pilot programmes',
        Region: ['Asia-Pacific', 'US / North America', 'Asia-Pacific', 'Europe', 'Asia-Pacific', 'Global / Multi-region'][variant], Country: variant % 2 ? 'Singapore' : 'Multiple markets',
        SourcePublishDate: `2026-11-${String(22 - variant).padStart(2, '0')}T08:00:00Z`,
        DBSImplication: 'Illustrative implication: evaluate customer value, integration needs and operational readiness before considering a limited pilot.',
        SourcePublisher: 'Pulse Demo Newsroom', ArticleImageUrl: articlePhotos[Id] || '', InDib: variant % 2 === 0
      });
    }
    return items;
  }, []);
}

export function createEvents(articles: INewsItem[]): IViewEvent[] {
  const types: InteractionType[] = ['Page view', 'Tile click', 'Source article click'];
  return Array.from({ length: 72 }, (_, index) => {
    const article = articles[index % articles.length];
    const InteractionType = types[index % types.length];
    return { Id: index + 1, Title: InteractionType === 'Page view' ? 'Innovation Pulse' : article.Title,
      ArticleId: InteractionType === 'Page view' ? 0 : article.Id,
      ViewerName: `Demo reader ${index % 6 + 1}`, ViewerAccount: `reader${index % 6 + 1}@example.invalid`,
      SourceUrl: InteractionType === 'Page view' ? '' : article.sourceurl,
      ViewedAt: `2026-${String(9 + Math.floor(index / 24)).padStart(2, '0')}-${String(index % 24 + 1).padStart(2, '0')}T09:00:00Z`, InteractionType };
  });
}
