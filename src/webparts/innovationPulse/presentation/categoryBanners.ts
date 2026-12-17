/** EDIT POINT: exact category labels, short descriptions and decorative banner images.
 * Bundled AI-generated JPEGs; see src/docs/banner-prompts.md for prompts and replacement.
 * Static requires let SPFx copy/hash the assets into the deployment package.
 * Approved SharePoint HTTPS image URLs can also be assigned to imageUrl.
 */
export interface ICategoryBanner { name: string; description: string; imageUrl: string; }
export const categoryBanners: ICategoryBanner[] = [
  { name: 'Asset & Wealth', description: 'New ideas shaping investing, portfolio management and wealth advice.', imageUrl: require('../assets/banners/wealth.jpg') },
  { name: 'Blockchain, Web3 & DeFi', description: 'Digital assets, blockchain networks and decentralised finance.', imageUrl: require('../assets/banners/blockchain.jpg') },
  { name: 'Customer & User Experience', description: 'Better design and smarter services for everyday customer journeys.', imageUrl: require('../assets/banners/experience.jpg') },
  { name: 'Emerging Innovations, Buzz & Trends', description: 'Fresh ideas and emerging technologies shaping what comes next.', imageUrl: require('../assets/banners/trends.jpg') },
  { name: 'GenAI', description: 'AI that creates content, powers assistants and transforms how we work.', imageUrl: require('../assets/banners/genai.jpg') },
  { name: 'Lending', description: 'New approaches to borrowing, credit decisions and access to finance.', imageUrl: require('../assets/banners/lending.jpg') },
  { name: 'Metaverse & Mixed Reality', description: 'Immersive experiences connecting physical and digital worlds.', imageUrl: require('../assets/banners/metaverse.jpg') },
  { name: 'Payments', description: 'Faster, simpler and more connected ways to move money.', imageUrl: require('../assets/banners/payments.jpg') },
  { name: 'Quantum Computing', description: 'Quantum technologies exploring new possibilities in computing.', imageUrl: require('../assets/banners/quantum.jpg') }
];
// eslint-disable-next-line @typescript-eslint/no-var-requires -- SPFx webpack resolves this static asset to its deployed URL.
export const defaultBanner: string = require('../assets/banners/landing.jpg');
export function bannerForCategory(category: string): string {
  const key = category.trim().toLowerCase();
  const match = categoryBanners.filter(entry => entry.name.toLowerCase() === key)[0];
  return match ? match.imageUrl : defaultBanner;
}
