import type { ClientModule } from 'claude-code'

// In cells of the app's code font, about 7 by 16 pixels: a dot is 3 pixels each way.
const DOT = { width: 0.42, height: 0.1875, gap: 0.28 }
// The button itself. Its region is a little wider: the app cuts at the region's edge, which would shave the right outline.
export const BUTTON = 7.5

type State = { isOver: boolean; isDown: boolean }

// The Side chat button beside the bar: a bubble and two words. This spot takes boxes and letters only, no pictures.
// The app pads every outlined box by itself, which leaves the words no room: each one here says padding 0.
const Side: ClientModule<null, State> = (_, surface) => {
  const { Box, Text } = surface.elements
  const now = surface.state ?? { isOver: false, isDown: false }
  surface.onPointer(event => {
    if (event.type === 'enter') surface.setState({ ...now, isOver: true })
    if (event.type === 'leave') surface.setState({ isOver: false, isDown: false })
    if (event.type === 'down' && event.button === 'left') surface.setState({ isOver: true, isDown: true })
    // A press is told by its release over the button: the state of a quick click is a frame behind.
    if (event.type === 'up' && event.button === 'left') {
      const isInside = event.x >= 0 && event.y >= 0 && event.x < BUTTON && event.y < (surface.rows || 4)
      surface.setState({ isOver: isInside, isDown: false })
      if (isInside) surface.post('press')
    }
  })
  const ink = now.isOver ? '#ffffff' : '#e4e4e4'

  return (
    <Box
      width={BUTTON}
      height="100%"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      padding={0}
      overflow="hidden"
      borderStyle="round"
      borderColor={now.isOver ? '#a6a6a6' : '#6a6a6a'}
      backgroundColor={now.isDown ? '#454545' : '#252525'}
    >
      <Box
        width={2.94}
        height={0.8125}
        marginBottom={0.1875}
        flexShrink={0}
        flexDirection="row"
        alignItems="center"
        justifyContent="center"
        gap={DOT.gap}
        padding={0}
        borderStyle="round"
        borderColor={ink}
      >
        {[0, 1, 2].map(i => (
          <Box key={`dot-${i}`} width={DOT.width} height={DOT.height} flexShrink={0} padding={0} borderStyle="round" borderColor={ink} backgroundColor={ink} />
        ))}
      </Box>
      <Text color={ink} wrap="truncate-end">Side</Text>
      <Text color={ink} wrap="truncate-end">chat</Text>
    </Box>
  )
}

export default Side
