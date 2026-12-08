import { cachedImageUrl, useImageUrl } from "../imageCache";

/** "King's Rock" → "kings-rock", the name PokéAPI's item sprites use. Works for any item. */
export const itemSlug = (item: string) =>
  item
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ'’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const remoteUrl = (slug: string) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;

interface ItemIconProps {
  item: string;
  size?: number;
}

/** An item's icon (held items, berries, balls...), from PokéAPI's sprites. Nothing while loading or when there's none. */
export function ItemIcon({ item, size = 24 }: ItemIconProps) {
  const slug = itemSlug(item);
  const url = useImageUrl(slug ? () => cachedImageUrl("items", slug, remoteUrl(slug)) : null, slug);
  if (!url) return <span className="item-icon item-icon-empty" style={{ width: size, height: size }} aria-hidden />;
  return <img className="item-icon" src={url} width={size} height={size} alt="" draggable={false} />;
}

/** An item's icon and name together. */
export function ItemLabel({ item, size }: ItemIconProps) {
  return (
    <span className="item-label" title={item}>
      <ItemIcon item={item} size={size} />
      {item}
    </span>
  );
}
