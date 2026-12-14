import { Box, Flex, HStack, Icon, Text, Button } from '@chakra-ui/react';
import { LogOut, TriangleAlert, Mic, MicOff, Users } from 'lucide-react';
import ControlBar from '@/components/ControlBar';
import { StreamAudio, MicMonitor } from '@/components/MediaStreamElement';
import ScreenStage from '@/components/ScreenStage';
import { useWatchRoom } from '@/hooks/useWatchRoom';

interface RoomScreenProps {
  roomCode: string;
  onLeave: () => void;
}

export default function RoomScreen({ roomCode, onLeave }: RoomScreenProps) {
  const room = useWatchRoom(roomCode);
  const connected = room.status === 'connected';
  // total people = self + partners
  const peopleCount = room.partnerCount + 1;

  let statusLabel: string;
  if (room.status === 'error') statusLabel = 'Disconnected';
  else if (room.status === 'connecting') statusLabel = 'Connecting...';
  else statusLabel = `${peopleCount} ${peopleCount === 1 ? 'person' : 'people'} here`;

  const dotColor =
    room.status === 'error' ? 'red.400' :
    room.partnerOnline && connected ? 'green.400' : 'yellow.300';

  return (
    <Flex direction="column" minH="100vh" bg="gray.950" color="whiteAlpha.900">
      <Flex
        as="header"
        wrap="wrap"
        align="center"
        justify="space-between"
        gap={3}
        borderBottom="1px solid"
        borderColor="whiteAlpha.200"
        px={{ base: 4, sm: 6 }}
        py={3}
      >
        <HStack spacing={3} minW={0}>
          <Text className="font-brand" fontSize="xl" color="yellow.400" lineHeight={1}>US</Text>
          <Text
            borderRadius="md"
            bg="whiteAlpha.100"
            px={2}
            py={1}
            fontFamily="mono"
            fontSize="xs"
            letterSpacing="0.2em"
            color="whiteAlpha.700"
          >
            {roomCode}
          </Text>
        </HStack>
        <HStack spacing={3}>
          <HStack
            spacing={2}
            borderRadius="full"
            bg="whiteAlpha.100"
            px={3}
            py={1.5}
            fontSize="xs"
            color="whiteAlpha.700"
          >
            <Box
              h={2} w={2}
              borderRadius="full"
              bg={dotColor}
              sx={dotColor === 'yellow.300' ? { animation: 'pulse 2s infinite' } : {}}
            />
            <Text>{statusLabel}</Text>
          </HStack>
          <HStack
            spacing={1.5}
            borderRadius="full"
            bg="whiteAlpha.100"
            px={3}
            py={1.5}
            fontSize="xs"
            color="whiteAlpha.700"
          >
            <Icon as={Users} boxSize={3.5} />
            <Text>{peopleCount}</Text>
          </HStack>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Icon as={LogOut} boxSize={4} />}
            color="whiteAlpha.700"
            _hover={{ bg: 'whiteAlpha.100', color: 'whiteAlpha.900' }}
            onClick={onLeave}
          >
            <Text display={{ base: 'none', sm: 'inline' }}>Leave</Text>
          </Button>
        </HStack>
      </Flex>

      <Flex as="main" flex={1} direction="column" gap={4} p={{ base: 4, sm: 6 }}>
        {room.status === 'error' && (
          <Banner>Connection lost. Refresh the page to rejoin.</Banner>
        )}
        {room.mediaError && <Banner>{room.mediaError}</Banner>}

        <ScreenStage
          roomCode={roomCode}
          partnerOnline={room.partnerOnline}
          partnerSharing={room.partnerSharing}
          partnerScreen={room.partnerScreen}
          partnerScreenAudio={room.partnerScreenAudio}
          localScreen={room.localScreen}
        />

        {room.isHost ? (
          <ControlBar
            disabled={!connected}
            isSharing={room.isSharing}
            partnerSharing={room.partnerSharing}
            micOn={room.micOn}
            onToggleShare={room.isSharing ? room.stopShare : room.startShare}
            onToggleMic={room.toggleMic}
          />
        ) : (
          <MicBar disabled={!connected} micOn={room.micOn} onToggleMic={room.toggleMic} />
        )}
      </Flex>

      {room.micStreams.map((s, i) => <StreamAudio key={i} stream={s} />)}
      <MicMonitor stream={room.localMicStream} />
    </Flex>
  );
}

function Banner({ children }: { children: string }) {
  return (
    <HStack
      spacing={3}
      borderRadius="xl"
      border="1px solid"
      borderColor="rgba(248,113,113,0.3)"
      bg="rgba(239,68,68,0.1)"
      px={4}
      py={3}
      fontSize="sm"
      color="red.200"
    >
      <Icon as={TriangleAlert} boxSize={4} flexShrink={0} />
      <Text>{children}</Text>
    </HStack>
  );
}

function MicBar({ disabled, micOn, onToggleMic }: { disabled: boolean; micOn: boolean; onToggleMic: () => void }) {
  return (
    <Flex
      align="center"
      justify="space-between"
      gap={3}
      borderRadius="2xl"
      border="1px solid"
      borderColor="whiteAlpha.200"
      bg="blackAlpha.600"
      p={3}
      px={4}
      backdropFilter="blur(12px)"
    >
      <Text fontSize="sm" color="whiteAlpha.600">
        {micOn ? 'Your mic is on — others can hear you.' : 'Mic is off. Turn it on to talk.'}
      </Text>
      <Button
        onClick={onToggleMic}
        isDisabled={disabled}
        leftIcon={<Icon as={micOn ? Mic : MicOff} boxSize={4} />}
        variant="outline"
        borderRadius="xl"
        size="sm"
        borderColor={micOn ? 'green.400' : 'whiteAlpha.200'}
        color={micOn ? 'green.300' : 'whiteAlpha.800'}
        bg={micOn ? 'rgba(72,187,120,0.15)' : 'transparent'}
        _hover={{ bg: micOn ? 'rgba(72,187,120,0.25)' : 'whiteAlpha.100' }}
        _active={{ transform: 'scale(0.95)' }}
        flexShrink={0}
      >
        {micOn ? 'Mic on' : 'Mic off'}
      </Button>
    </Flex>
  );
}
