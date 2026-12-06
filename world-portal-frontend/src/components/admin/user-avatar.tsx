import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, initials } from "@/lib/utils";

type Props = React.ComponentProps<typeof Avatar> & {
  user: { name: string; avatar?: string };
};

export function UserAvatar({ user, className, ...props }: Props) {
  return (
    <Avatar
      className={cn(
        "shrink-0 border border-border/80 shadow-xs ring-1 ring-primary/20",
        className,
      )}
      {...props}
    >
      {user.avatar ? <AvatarImage src={user.avatar} alt={user.name} /> : null}
      <AvatarFallback className="bg-gradient-to-br from-brand-600 to-cyan-600 text-[11px] font-bold tracking-wider text-white uppercase">
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
