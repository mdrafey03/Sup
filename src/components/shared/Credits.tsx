/** The credit the exercise animations' licence (CC BY 4.0) asks for. Keep it wherever they are shown. */
export function Credits() {
  const link = 'underline underline-offset-2 hover:text-foreground'
  return (
    <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
      Exercise animations:{' '}
      <a className={link} href="https://github.com/laurentwu/open-exercises-dataset" target="_blank" rel="noreferrer">
        Open Exercises Dataset
      </a>{' '}
      by Laurent Wu,{' '}
      <a className={link} href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
        CC BY 4.0
      </a>
      , resized and converted to video. Food photos: Unsplash.
    </p>
  )
}
