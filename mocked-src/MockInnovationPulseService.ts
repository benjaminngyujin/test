import { IInnovationPulseService } from '../src/webparts/innovationPulse/services/IInnovationPulseService';
import { INewsItem, IViewEvent, InteractionType } from '../src/webparts/innovationPulse/models/NewsModels';
import { createArticles, createEvents } from './fixtures';

export type Scenario = 'populated' | 'empty' | 'news-error' | 'no-insights' | 'empty-insights' | 'insights-error' | 'tracking-error' | 'sparse' | 'fast-image-errors' | 'fast-no-images';
export const scenarios: Scenario[] = ['populated', 'empty', 'news-error', 'no-insights', 'empty-insights', 'insights-error', 'tracking-error', 'sparse', 'fast-image-errors', 'fast-no-images'];

export class MockInnovationPulseService implements IInnovationPulseService {
  private readonly articles: INewsItem[] = createArticles();
  private events: IViewEvent[];
  public constructor(private readonly scenario: Scenario = 'populated', private readonly delayMs = 250, origin = 'http://localhost:4322') {
    // Source links stay on the local mock host, including when a different port is used.
    this.articles.forEach(article => { article.sourceurl = new URL(article.sourceurl, origin).href; });
    if (scenario === 'sparse') {
      this.articles = [{ ...this.articles[0], Title: 'A deliberately long demonstration headline to exercise wrapping in small cards and narrow article readers across different screen sizes',
        Category: 'New demonstration category', SubCategory: '', Region: '', Country: '', SourcePublishDate: '', SourcePublisher: '', DBSImplication: '', sourceurl: '' },
      { ...this.articles[1], Category: '', articledate: '', articlebody: '' }];
    }
    if (scenario === 'fast-image-errors') {
      this.articles = [
        { ...this.articles[0], Title: 'Fixture with a broken image link', ArticleImageUrl: '/missing-fast-fixture.jpg' },
        { ...this.articles[1], Title: 'Fixture without an image in the list', ArticleImageUrl: '' },
        { ...this.articles[2], Title: 'Fixture with an invalid image URL', ArticleImageUrl: 'data:text/plain,invalid' },
        this.articles[6]
      ];
    }
    if (scenario === 'fast-no-images') {
      this.articles = this.articles.map(article => ({ ...article, ArticleImageUrl: '' }));
    }
    this.events = scenario === 'empty-insights' ? [] : createEvents(this.articles);
  }
  private async wait(): Promise<void> { await new Promise(resolve => setTimeout(resolve, this.delayMs)); }
  public async getNews(): Promise<INewsItem[]> {
    await this.wait();
    if (this.scenario === 'news-error') throw new Error('Simulated news request failure. Select Populated to recover.');
    return this.scenario === 'empty' ? [] : this.articles.map(article => ({ ...article }));
  }
  public async canReadInsights(): Promise<boolean> { return this.scenario !== 'no-insights'; }
  public async getViews(): Promise<IViewEvent[]> {
    await this.wait();
    if (this.scenario === 'no-insights') throw new Error('Simulated access denied.');
    if (this.scenario === 'insights-error') throw new Error('Simulated insights request failure.');
    return this.events.map(event => ({ ...event }));
  }
  public async track(item: { Id: number; Title: string; sourceurl?: string }, interactionType: InteractionType): Promise<void> {
    if (this.scenario === 'tracking-error') throw new Error('Simulated tracking failure; reading remains available.');
    if (this.scenario === 'no-insights' || this.scenario === 'empty-insights') return;
    this.events.push({ Id: this.events.length + 1, Title: item.Title, ArticleId: item.Id,
      ViewerName: 'Local demo reader', ViewerAccount: 'local@example.invalid', SourceUrl: item.sourceurl || '',
      ViewedAt: new Date().toISOString(), InteractionType: interactionType });
  }
}
